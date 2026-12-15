insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('student-documents', 'student-documents', false, 10485760, array['application/pdf'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create table public.student_documents (
  id uuid primary key default gen_random_uuid(),
  student_profile_id uuid not null references public.student_profiles (id) on delete restrict,
  title text not null check (length(trim(title)) between 1 and 120),
  document_type text not null check (document_type in ('certificado', 'documento')),
  file_name text not null check (length(trim(file_name)) between 1 and 160),
  file_path text not null unique,
  file_size integer not null check (file_size between 1 and 10485760),
  created_by uuid not null default auth.uid() references auth.users (id) on delete restrict,
  created_at timestamptz not null default now()
);

create index student_documents_profile_created_idx
  on public.student_documents (student_profile_id, created_at desc);

alter table public.student_documents enable row level security;
create policy "Staff can read accessible student documents" on public.student_documents
  for select to authenticated
  using (
    public.is_school_management()
    or exists (
      select 1
      from public.students as enrollment
      where enrollment.student_profile_id = student_documents.student_profile_id
        and public.can_access_class(enrollment.class_id)
    )
  );
create policy "Management can upload student documents" on public.student_documents
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and public.is_school_management()
  );
create policy "Management can remove student documents" on public.student_documents
  for delete to authenticated
  using (public.is_school_management());

grant select, insert, delete on public.student_documents to authenticated;
revoke all on public.student_documents from anon, public;

create table public.module_materials (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.modules (id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 120),
  drive_url text not null
    check (
      length(drive_url) <= 2048
      and drive_url ~* '^https://(drive\.google\.com|docs\.google\.com)/'
    ),
  created_by uuid not null default auth.uid() references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (module_id, drive_url)
);

create index module_materials_module_created_idx
  on public.module_materials (module_id, created_at);

alter table public.module_materials enable row level security;
create policy "Staff can read materials in accessible classes" on public.module_materials
  for select to authenticated
  using (
    public.current_staff_role() is not null
    and exists (
      select 1 from public.modules as module
      where module.id = module_materials.module_id
        and public.can_access_class(module.class_id)
    )
  );
create policy "Staff can add materials in accessible classes" on public.module_materials
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and public.current_staff_role() is not null
    and exists (
      select 1 from public.modules as module
      where module.id = module_materials.module_id
        and public.can_access_class(module.class_id)
    )
  );
create policy "Staff can remove materials in accessible classes" on public.module_materials
  for delete to authenticated
  using (
    public.current_staff_role() is not null
    and exists (
      select 1 from public.modules as module
      where module.id = module_materials.module_id
        and public.can_access_class(module.class_id)
    )
  );

create policy "Staff can update materials in accessible classes" on public.module_materials
  for update to authenticated
  using (
    public.current_staff_role() is not null
    and exists (
      select 1 from public.modules as module
      where module.id = module_materials.module_id
        and public.can_access_class(module.class_id)
    )
  )
  with check (
    public.current_staff_role() is not null
    and exists (
      select 1 from public.modules as module
      where module.id = module_materials.module_id
        and public.can_access_class(module.class_id)
    )
  );

grant select, insert, update (title, drive_url), delete on public.module_materials to authenticated;
revoke all on public.module_materials from anon, public;

drop policy if exists "Management can read student document files" on storage.objects;
create policy "Management and class staff can read student document files" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'student-documents'
    and exists (
      select 1 from public.student_documents as document
      where document.file_path = storage.objects.name
    )
  );
drop policy if exists "Management can upload student document files" on storage.objects;
create policy "Management can upload student document files" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'student-documents'
    and public.is_school_management()
    and exists (
      select 1 from public.student_profiles as profile
      where profile.id::text = (storage.foldername(name))[1]
    )
  );
drop policy if exists "Management can delete student document files" on storage.objects;
create policy "Management can delete student document files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'student-documents' and public.is_school_management());
