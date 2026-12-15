create or replace function public.list_school_staff()
returns table (
  user_id uuid,
  email text,
  staff_role text,
  staff_status text,
  teacher_catalog_id uuid,
  teacher_name text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_school_management() then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;

  return query
  select auth_user.id,
    auth_user.email::text,
    profile.staff_role,
    profile.staff_status,
    teacher.id,
    teacher.name
  from auth.users as auth_user
  join public.profiles as profile on profile.id = auth_user.id
  left join public.teachers as teacher on teacher.auth_user_id = auth_user.id
  order by lower(auth_user.email);
end;
$$;

create or replace function public.set_school_teacher_account(target_teacher_id uuid, target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_role text;
  target_status text;
  current_teacher_user_id uuid;
begin
  if not public.is_school_management() then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;

  select teacher.auth_user_id into current_teacher_user_id
  from public.teachers as teacher
  where teacher.id = target_teacher_id
  for update;

  if not found then
    raise exception 'Professor não encontrado.' using errcode = 'P0002';
  end if;

  if target_user_id is not null then
    select profile.staff_role, profile.staff_status
      into target_role, target_status
    from public.profiles as profile
    where profile.id = target_user_id;

    if target_role is distinct from 'professor' or target_status is distinct from 'ativo' then
      raise exception 'Vincule apenas uma conta ativa com perfil de professor.' using errcode = '22023';
    end if;

    if current_teacher_user_id is not null and current_teacher_user_id <> target_user_id then
      raise exception 'Este professor já está vinculado a outra conta.' using errcode = '23505';
    end if;

    update public.teachers
    set auth_user_id = null
    where auth_user_id = target_user_id
      and id <> target_teacher_id;
  end if;

  update public.teachers
  set auth_user_id = target_user_id
  where id = target_teacher_id;
end;
$$;

revoke all on function public.list_school_staff() from public, anon;
revoke all on function public.set_school_teacher_account(uuid, uuid) from public, anon;
grant execute on function public.list_school_staff() to authenticated;
grant execute on function public.set_school_teacher_account(uuid, uuid) to authenticated;
