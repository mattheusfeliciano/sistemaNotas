-- Apenas a gestão pode criar, alterar ou remover entradas do catálogo de professores.
-- A leitura continua disponível à equipe para selecionar professores nas turmas.
drop policy if exists "Owners and management manage teacher catalogs" on public.teachers;
drop policy if exists "Management manages teacher catalogs" on public.teachers;

create policy "Management manages teacher catalogs" on public.teachers
  for all to authenticated
  using (public.is_school_management())
  with check (public.is_school_management());
