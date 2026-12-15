-- Mantém identidade permanente do aluno separada da matrícula em uma turma.
-- Cada matrícula legada recebe um perfil próprio para evitar unir homônimos
-- ou presumir que nomes iguais representam a mesma pessoa.
create table public.student_profiles (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 160),
  created_by uuid not null default auth.uid() references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.students
  add column student_profile_id uuid,
  add column enrollment_status text not null default 'ativo'
    check (enrollment_status in ('ativo', 'encerrado')),
  add column ended_at date;

insert into public.student_profiles (id, name, created_by, created_at)
select student.id, student.name, class.owner_id, student.created_at
from public.students as student
join public.classes as class on class.id = student.class_id;

update public.students
set student_profile_id = id;

alter table public.students
  alter column student_profile_id set not null,
  add constraint students_student_profile_id_fkey
    foreign key (student_profile_id) references public.student_profiles (id) on delete restrict,
  add constraint students_enrollment_status_end_date_check
    check (
      (enrollment_status = 'ativo' and ended_at is null)
      or (enrollment_status = 'encerrado' and ended_at is not null)
    );

create index students_student_profile_id_idx on public.students (student_profile_id);
create index students_class_status_idx on public.students (class_id, enrollment_status);
create unique index students_one_active_profile_per_class_idx
  on public.students (class_id, student_profile_id)
  where enrollment_status = 'ativo';

alter table public.student_profiles enable row level security;
create policy "Staff can read accessible student profiles" on public.student_profiles
  for select to authenticated
  using (
    public.is_school_management()
    or exists (
      select 1 from public.students as enrollment
      where enrollment.student_profile_id = student_profiles.id
        and public.can_access_class(enrollment.class_id)
    )
  );
create policy "Staff can create student profiles" on public.student_profiles
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and public.current_staff_role() in ('gestao', 'professor')
  );
create policy "Staff can update accessible student profiles" on public.student_profiles
  for update to authenticated
  using (
    public.is_school_management()
    or exists (
      select 1 from public.students as enrollment
      where enrollment.student_profile_id = student_profiles.id
        and public.can_access_class(enrollment.class_id)
    )
  )
  with check (
    public.is_school_management()
    or exists (
      select 1 from public.students as enrollment
      where enrollment.student_profile_id = student_profiles.id
        and public.can_access_class(enrollment.class_id)
    )
  );

drop policy if exists "Staff manage attendance in accessible classes" on public.attendance_records;
create policy "Staff manage attendance for active enrollments" on public.attendance_records
  for all to authenticated
  using (public.can_access_class(class_id))
  with check (
    public.can_access_class(class_id)
    and exists (
      select 1
      from public.students as enrollment
      join public.attendance_sessions as lesson
        on lesson.id = attendance_records.session_id
       and lesson.class_id = attendance_records.class_id
      where enrollment.id = attendance_records.student_id
        and enrollment.class_id = attendance_records.class_id
        and (
          enrollment.enrollment_status = 'ativo'
          or lesson.session_date <= enrollment.ended_at
        )
    )
  );

grant select, insert on public.student_profiles to authenticated;
grant update (name) on public.student_profiles to authenticated;
revoke all on public.student_profiles from anon, public;

create or replace function public.sync_student_enrollment_profile_name()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.name is distinct from old.name then
    update public.students
    set name = new.name
    where student_profile_id = new.id;
  end if;
  return new;
end;
$$;

create trigger sync_student_enrollment_profile_name
  after update of name on public.student_profiles
  for each row execute function public.sync_student_enrollment_profile_name();
revoke all on function public.sync_student_enrollment_profile_name() from public, anon, authenticated;
