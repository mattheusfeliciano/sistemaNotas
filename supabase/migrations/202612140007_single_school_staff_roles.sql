-- Estrutura simples para uma única escola. Os alunos continuam sendo registros
-- vinculados às turmas; o portal de consulta será adicionado em etapa posterior.

alter table public.profiles
  add column staff_role text not null default 'professor'
    check (staff_role in ('gestao', 'professor')),
  add column staff_status text not null default 'pendente'
    check (staff_status in ('pendente', 'ativo', 'bloqueado'));

-- Preserva o acesso de quem já usava a instalação. Novas contas aguardam
-- aprovação manual da gestão antes de receber acesso ao sistema.
update public.profiles set staff_status = 'ativo';

-- Liga uma entrada existente do catálogo de professores a uma conta autenticada.
alter table public.teachers
  add column auth_user_id uuid unique references auth.users (id) on delete set null;

create or replace function public.current_staff_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select profile.staff_role
  from public.profiles as profile
  where profile.id = (select auth.uid())
    and profile.staff_status = 'ativo';
$$;

create or replace function public.is_school_management()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_staff_role() = 'gestao', false);
$$;

create or replace function public.can_access_class(target_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_staff_role() in ('gestao', 'professor')
    and (
      public.is_school_management()
      or exists (
      select 1
      from public.classes as class
      where class.id = target_class_id
        and class.owner_id = (select auth.uid())
      )
      or exists (
      select 1
      from public.classes as class
      join public.teachers as teacher on teacher.id = class.teacher_id
      where class.id = target_class_id
        and teacher.auth_user_id = (select auth.uid())
      )
    );
$$;

create or replace function public.set_school_staff_role(target_user_id uuid, new_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing_role text;
begin
  if not public.is_school_management() then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;

  if new_role is null or new_role not in ('gestao', 'professor') then
    raise exception 'Perfil inválido.' using errcode = '22023';
  end if;

  select profile.staff_role into existing_role
  from public.profiles as profile
  where profile.id = target_user_id;

  if existing_role is null then
    raise exception 'Usuário não encontrado.' using errcode = 'P0002';
  end if;

  if existing_role = 'gestao' and new_role <> 'gestao'
    and not exists (
      select 1 from public.profiles as profile
      where profile.staff_role = 'gestao'
        and profile.staff_status = 'ativo'
        and profile.id <> target_user_id
    ) then
    raise exception 'A escola precisa manter ao menos um usuário de gestão.' using errcode = '23514';
  end if;

  update public.profiles set staff_role = new_role where id = target_user_id;
end;
$$;

create or replace function public.set_school_staff_status(target_user_id uuid, new_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing_role text;
begin
  if not public.is_school_management() then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;

  if new_status is null or new_status not in ('pendente', 'ativo', 'bloqueado') then
    raise exception 'Situação inválida.' using errcode = '22023';
  end if;

  select profile.staff_role into existing_role
  from public.profiles as profile
  where profile.id = target_user_id;

  if existing_role is null then
    raise exception 'Usuário não encontrado.' using errcode = 'P0002';
  end if;

  if existing_role = 'gestao' and new_status <> 'ativo'
    and not exists (
      select 1 from public.profiles as profile
      where profile.staff_role = 'gestao'
        and profile.staff_status = 'ativo'
        and profile.id <> target_user_id
    ) then
    raise exception 'A escola precisa manter ao menos um usuário de gestão ativo.' using errcode = '23514';
  end if;

  update public.profiles set staff_status = new_status where id = target_user_id;
end;
$$;

revoke all on function public.current_staff_role() from public, anon;
revoke all on function public.is_school_management() from public, anon;
revoke all on function public.can_access_class(uuid) from public, anon;
revoke all on function public.set_school_staff_role(uuid, text) from public, anon;
revoke all on function public.set_school_staff_status(uuid, text) from public, anon;
grant execute on function public.current_staff_role() to authenticated;
grant execute on function public.is_school_management() to authenticated;
grant execute on function public.can_access_class(uuid) to authenticated;
grant execute on function public.set_school_staff_role(uuid, text) to authenticated;
grant execute on function public.set_school_staff_status(uuid, text) to authenticated;

-- Os catálogos são compartilhados nesta escola; operações de escrita continuam
-- limitadas ao dono do registro ou à gestão.
drop policy if exists "Teachers manage their course catalogs" on public.courses;
drop policy if exists "Teachers manage their teacher catalogs" on public.teachers;
create policy "School staff can read course catalogs" on public.courses
  for select to authenticated using (public.current_staff_role() is not null);
create policy "School staff can read teacher catalogs" on public.teachers
  for select to authenticated using (public.current_staff_role() is not null);
create policy "Owners and management manage course catalogs" on public.courses
  for all to authenticated
  using (owner_id = (select auth.uid()) or public.is_school_management())
  with check (owner_id = (select auth.uid()) or public.is_school_management());
create policy "Owners and management manage teacher catalogs" on public.teachers
  for all to authenticated
  using (owner_id = (select auth.uid()) or public.is_school_management())
  with check (owner_id = (select auth.uid()) or public.is_school_management());

-- Os vínculos compostos anteriores exigiam que turma, curso e professor
-- tivessem o mesmo criador. Na escola única, o catálogo pode ser compartilhado.
alter table public.classes drop constraint if exists classes_course_owner_fkey;
alter table public.classes drop constraint if exists classes_teacher_owner_fkey;
alter table public.classes
  add constraint classes_course_id_fkey foreign key (course_id) references public.courses (id),
  add constraint classes_teacher_id_fkey foreign key (teacher_id) references public.teachers (id);

drop policy if exists "Teachers manage their classes" on public.classes;
create policy "School staff can read accessible classes" on public.classes
  for select to authenticated using (public.can_access_class(id));
create policy "School staff can create their classes" on public.classes
  for insert to authenticated
  with check (owner_id = (select auth.uid()) and public.current_staff_role() in ('gestao', 'professor'));
create policy "Owners and management update classes" on public.classes
  for update to authenticated
  using (owner_id = (select auth.uid()) or public.is_school_management())
  with check (owner_id = (select auth.uid()) or public.is_school_management());
create policy "Owners and management delete classes" on public.classes
  for delete to authenticated
  using (owner_id = (select auth.uid()) or public.is_school_management());

drop policy if exists "Teachers manage students in their classes" on public.students;
drop policy if exists "Teachers manage modules in their classes" on public.modules;
drop policy if exists "Teachers manage grades in their classes" on public.module_grades;
drop policy if exists "Teachers manage sessions in their classes" on public.attendance_sessions;
drop policy if exists "Teachers manage attendance in their classes" on public.attendance_records;
create policy "Staff manage students in accessible classes" on public.students
  for all to authenticated
  using (public.can_access_class(class_id))
  with check (public.can_access_class(class_id));
create policy "Staff manage modules in accessible classes" on public.modules
  for all to authenticated
  using (public.can_access_class(class_id))
  with check (public.can_access_class(class_id));
create policy "Staff manage grades in accessible classes" on public.module_grades
  for all to authenticated
  using (public.can_access_class(class_id))
  with check (public.can_access_class(class_id));
create policy "Staff manage sessions in accessible classes" on public.attendance_sessions
  for all to authenticated
  using (public.can_access_class(class_id))
  with check (public.can_access_class(class_id));
create policy "Staff manage attendance in accessible classes" on public.attendance_records
  for all to authenticated
  using (public.can_access_class(class_id))
  with check (public.can_access_class(class_id));

-- Bootstrap manual, após criar a conta da gestão (substitua pelo e-mail real):
-- update public.profiles as profile
-- set staff_role = 'gestao', staff_status = 'ativo'
-- from auth.users as auth_user
-- where auth_user.id = profile.id
--   and lower(auth_user.email) = lower('EMAIL_DA_GESTAO');
--
-- Vincule a conta do professor ao registro correspondente no catálogo:
-- update public.teachers as teacher
-- set auth_user_id = auth_user.id
-- from auth.users as auth_user
-- where lower(auth_user.email) = lower('EMAIL_DO_PROFESSOR')
--   and teacher.name = 'NOME_NO_CADASTRO';
