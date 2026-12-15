create extension if not exists pgcrypto with schema extensions;

create table public.student_portal_credentials (
  student_profile_id uuid primary key references public.student_profiles (id) on delete cascade,
  access_code_hash text not null unique check (access_code_hash ~ '^[0-9a-f]{64}$'),
  pin_hash text not null,
  active boolean not null default true,
  updated_by uuid not null references auth.users (id) on delete restrict,
  updated_at timestamptz not null default now()
);

create table public.student_portal_rate_limits (
  scope text not null check (scope in ('ip', 'code')),
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null default now(),
  attempts integer not null default 0 check (attempts >= 0),
  updated_at timestamptz not null default now(),
  primary key (scope, key_hash)
);
create index student_portal_rate_limits_updated_idx on public.student_portal_rate_limits (updated_at);

alter table public.student_portal_credentials enable row level security;
alter table public.student_portal_rate_limits enable row level security;
revoke all on public.student_portal_credentials, public.student_portal_rate_limits from public, anon, authenticated;
grant all on public.student_portal_credentials, public.student_portal_rate_limits to service_role;

create or replace function public.rotate_student_portal_credential(
  p_actor uuid,
  p_student_profile_id uuid,
  p_access_code text,
  p_pin text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized_code text := upper(regexp_replace(trim(p_access_code), '[^A-Z0-9]', '', 'g'));
begin
  if not exists (
    select 1 from public.profiles as profile
    where profile.id = p_actor
      and profile.staff_role = 'gestao'
      and profile.staff_status = 'ativo'
  ) then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.student_profiles where id = p_student_profile_id)
    or not exists (select 1 from public.students where student_profile_id = p_student_profile_id) then
    raise exception 'Aluno não encontrado.' using errcode = 'P0002';
  end if;
  if p_access_code is null or p_pin is null or normalized_code !~ '^[A-Z2-7]{20}$' or p_pin !~ '^[0-9]{8}$' then
    raise exception 'Credencial inválida.' using errcode = '22023';
  end if;

  insert into public.student_portal_credentials (student_profile_id, access_code_hash, pin_hash, updated_by)
  values (
    p_student_profile_id,
    encode(extensions.digest(convert_to(normalized_code, 'UTF8'), 'sha256'), 'hex'),
    extensions.crypt(p_pin, extensions.gen_salt('bf', 10)),
    p_actor
  )
  on conflict (student_profile_id) do update
    set access_code_hash = excluded.access_code_hash,
        pin_hash = excluded.pin_hash,
        active = true,
        updated_by = excluded.updated_by,
        updated_at = now();
end;
$$;

create or replace function public.revoke_student_portal_credential(p_actor uuid, p_student_profile_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.profiles as profile
    where profile.id = p_actor
      and profile.staff_role = 'gestao'
      and profile.staff_status = 'ativo'
  ) then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  update public.student_portal_credentials
  set active = false, updated_by = p_actor, updated_at = now()
  where student_profile_id = p_student_profile_id;
end;
$$;

create or replace function public.consult_student_portal(
  p_access_code text,
  p_pin text,
  p_ip_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized_code text := upper(regexp_replace(trim(p_access_code), '[^A-Z0-9]', '', 'g'));
  code_hash text;
  credential public.student_portal_credentials%rowtype;
  ip_attempts integer;
  code_attempts integer;
  response jsonb;
begin
  if p_access_code is null or p_pin is null or p_ip_hash is null
    or normalized_code !~ '^[A-Z2-7]{20}$' or p_pin !~ '^[0-9]{8}$' or p_ip_hash !~ '^[0-9a-f]{64}$' then
    return null;
  end if;
  code_hash := encode(extensions.digest(convert_to(normalized_code, 'UTF8'), 'sha256'), 'hex');
  perform pg_advisory_xact_lock(hashtextextended('ip:' || p_ip_hash, 0));
  perform pg_advisory_xact_lock(hashtextextended('code:' || code_hash, 0));

  delete from public.student_portal_rate_limits where updated_at < now() - interval '1 day';
  select attempts into ip_attempts from public.student_portal_rate_limits
  where scope = 'ip' and key_hash = p_ip_hash and window_started_at > now() - interval '15 minutes';
  select attempts into code_attempts from public.student_portal_rate_limits
  where scope = 'code' and key_hash = code_hash and window_started_at > now() - interval '15 minutes';
  if coalesce(ip_attempts, 0) >= 30 or coalesce(code_attempts, 0) >= 5 then
    return null;
  end if;

  insert into public.student_portal_rate_limits (scope, key_hash, attempts)
  values ('ip', p_ip_hash, 1)
  on conflict (scope, key_hash) do update
    set attempts = case when student_portal_rate_limits.window_started_at <= now() - interval '15 minutes' then 1 else student_portal_rate_limits.attempts + 1 end,
        window_started_at = case when student_portal_rate_limits.window_started_at <= now() - interval '15 minutes' then now() else student_portal_rate_limits.window_started_at end,
        updated_at = now()
  returning attempts into ip_attempts;
  insert into public.student_portal_rate_limits (scope, key_hash, attempts)
  values ('code', code_hash, 1)
  on conflict (scope, key_hash) do update
    set attempts = case when student_portal_rate_limits.window_started_at <= now() - interval '15 minutes' then 1 else student_portal_rate_limits.attempts + 1 end,
        window_started_at = case when student_portal_rate_limits.window_started_at <= now() - interval '15 minutes' then now() else student_portal_rate_limits.window_started_at end,
        updated_at = now()
  returning attempts into code_attempts;

  select * into credential from public.student_portal_credentials
  where access_code_hash = code_hash and active;
  if not found or extensions.crypt(p_pin, credential.pin_hash) <> credential.pin_hash then
    return null;
  end if;

  select jsonb_build_object(
    'studentName', profile.name,
    'enrollments', coalesce(jsonb_agg(
      jsonb_build_object(
        'className', class.name,
        'course', class.course,
        'status', enrollment.enrollment_status,
        'endedAt', enrollment.ended_at,
        'modules', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', module.id,
            'name', module.name,
            'order', module.sort_order,
            'status', module.status,
            'model', module.model,
            'officeComponent', module.office_component,
            'scores', jsonb_strip_nulls(jsonb_build_object(
              'prova', grade.exam,
              'trabalhos', (select coalesce(jsonb_agg(work.score order by work.pos), '[]'::jsonb) from (values (1, grade.work_1), (2, grade.work_2), (3, grade.work_3)) as work(pos, score) where work.score is not null),
              'projeto', grade.project,
              'teorica', grade.theory,
              'pratica', grade.practice,
              'notaUnica', grade.single_grade,
              'word', grade.word_grade,
              'excel', grade.excel_grade,
              'powerpoint', grade.powerpoint_grade
            )),
            'materials', coalesce((
              select jsonb_agg(jsonb_build_object('id', material.id, 'title', material.title, 'driveUrl', material.drive_url) order by material.created_at)
              from public.module_materials as material where material.module_id = module.id
            ), '[]'::jsonb)
          ) order by module.sort_order)
          from public.modules as module
          left join public.module_grades as grade on grade.module_id = module.id and grade.student_id = enrollment.id
          where module.class_id = class.id
        ), '[]'::jsonb)
      ) order by class.created_at
    ), '[]'::jsonb)
  ) into response
  from public.student_profiles as profile
  join public.students as enrollment on enrollment.student_profile_id = profile.id
  join public.classes as class on class.id = enrollment.class_id
  where profile.id = credential.student_profile_id
  group by profile.id, profile.name;

  delete from public.student_portal_rate_limits where (scope = 'ip' and key_hash = p_ip_hash) or (scope = 'code' and key_hash = code_hash);
  return response;
end;
$$;

revoke all on function public.rotate_student_portal_credential(uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.revoke_student_portal_credential(uuid, uuid) from public, anon, authenticated;
revoke all on function public.consult_student_portal(text, text, text) from public, anon, authenticated;
grant execute on function public.rotate_student_portal_credential(uuid, uuid, text, text) to service_role;
grant execute on function public.revoke_student_portal_credential(uuid, uuid) to service_role;
grant execute on function public.consult_student_portal(text, text, text) to service_role;
