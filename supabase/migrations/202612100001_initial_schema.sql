create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  passing_grade numeric(4, 2) not null default 7 check (passing_grade between 0 and 10),
  created_at timestamptz not null default now()
);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  course text not null check (length(trim(course)) between 1 and 160),
  created_at timestamptz not null default now()
);
create index classes_owner_id_idx on public.classes (owner_id);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 160),
  call_number text check (call_number is null or length(call_number) <= 32),
  created_at timestamptz not null default now(),
  unique (id, class_id)
);
create index students_class_id_idx on public.students (class_id);

create table public.modules (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 160),
  sort_order integer not null check (sort_order > 0),
  status text not null default 'andamento' check (status in ('andamento', 'concluido')),
  model text not null check (model in ('prova-trabalhos', 'projeto', 'teorica-pratica')),
  created_at timestamptz not null default now(),
  unique (id, class_id)
);
create index modules_class_id_idx on public.modules (class_id);

create table public.module_grades (
  class_id uuid not null,
  student_id uuid not null,
  module_id uuid not null,
  exam numeric(4, 2) check (exam between 0 and 10),
  work_1 numeric(4, 2) check (work_1 between 0 and 10),
  work_2 numeric(4, 2) check (work_2 between 0 and 10),
  work_3 numeric(4, 2) check (work_3 between 0 and 10),
  project numeric(4, 2) check (project between 0 and 10),
  theory numeric(4, 2) check (theory between 0 and 10),
  practice numeric(4, 2) check (practice between 0 and 10),
  updated_at timestamptz not null default now(),
  primary key (student_id, module_id),
  foreign key (student_id, class_id) references public.students (id, class_id) on delete cascade,
  foreign key (module_id, class_id) references public.modules (id, class_id) on delete cascade
);
create index module_grades_class_id_idx on public.module_grades (class_id);

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();
revoke all on function public.create_profile_for_new_user() from public;

alter table public.profiles enable row level security;
alter table public.classes enable row level security;
alter table public.students enable row level security;
alter table public.modules enable row level security;
alter table public.module_grades enable row level security;

create policy "Teachers can read their own profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "Teachers can update their own profile" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "Teachers manage their classes" on public.classes
  for all to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);

create policy "Teachers manage students in their classes" on public.students
  for all to authenticated
  using (exists (select 1 from public.classes c where c.id = students.class_id and c.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.classes c where c.id = students.class_id and c.owner_id = (select auth.uid())));

create policy "Teachers manage modules in their classes" on public.modules
  for all to authenticated
  using (exists (select 1 from public.classes c where c.id = modules.class_id and c.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.classes c where c.id = modules.class_id and c.owner_id = (select auth.uid())));

create policy "Teachers manage grades in their classes" on public.module_grades
  for all to authenticated
  using (exists (select 1 from public.classes c where c.id = module_grades.class_id and c.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.classes c where c.id = module_grades.class_id and c.owner_id = (select auth.uid())));

revoke all on public.profiles, public.classes, public.students, public.modules, public.module_grades from anon, public;
grant select on public.profiles to authenticated;
grant update (passing_grade) on public.profiles to authenticated;
grant select, insert, update, delete on public.classes, public.students, public.modules, public.module_grades to authenticated;
