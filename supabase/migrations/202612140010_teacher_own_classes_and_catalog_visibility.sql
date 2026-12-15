-- Professores consultam apenas o próprio cadastro; gestão mantém acesso ao catálogo completo.
drop policy if exists "School staff can read teacher catalogs" on public.teachers;
create policy "Staff can read permitted teacher catalogs" on public.teachers
  for select to authenticated
  using (public.is_school_management() or auth_user_id = (select auth.uid()));

-- Professor cria e atualiza turmas somente com seu próprio cadastro associado.
-- Gestão pode selecionar qualquer professor da escola.
drop policy if exists "School staff can create their classes" on public.classes;
create policy "Staff create classes with permitted teacher link" on public.classes
  for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and (
      public.is_school_management()
      or (
        public.current_staff_role() = 'professor'
        and teacher_id = (
          select teacher.id from public.teachers as teacher
          where teacher.auth_user_id = (select auth.uid())
        )
      )
    )
  );

drop policy if exists "Owners and management update classes" on public.classes;
create policy "Owners and management update permitted classes" on public.classes
  for update to authenticated
  using (owner_id = (select auth.uid()) or public.is_school_management())
  with check (
    public.is_school_management()
    or (
      owner_id = (select auth.uid())
      and public.current_staff_role() = 'professor'
      and teacher_id = (
        select teacher.id from public.teachers as teacher
        where teacher.auth_user_id = (select auth.uid())
      )
    )
  );
