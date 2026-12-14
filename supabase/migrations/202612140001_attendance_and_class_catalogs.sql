create table public.courses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 160),
  created_at timestamptz not null default now(),
  unique (owner_id, name)
);

create table public.teachers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 160),
  created_at timestamptz not null default now(),
  unique (owner_id, name)
);

insert into public.courses (owner_id, name)
select distinct owner_id, trim(course) from public.classes
where length(trim(course)) between 1 and 160
on conflict (owner_id, name) do nothing;

alter table public.classes add column course_id uuid references public.courses (id);
alter table public.classes add column teacher_id uuid references public.teachers (id);
alter table public.classes add column weekly_lessons smallint not null default 1 check (weekly_lessons in (1, 2));

update public.classes c set course_id = catalog.id
from public.courses catalog
where catalog.owner_id = c.owner_id and catalog.name = trim(c.course);

alter table public.courses add constraint courses_id_owner_unique unique (id, owner_id);
alter table public.teachers add constraint teachers_id_owner_unique unique (id, owner_id);
alter table public.classes drop constraint classes_course_id_fkey;
alter table public.classes drop constraint classes_teacher_id_fkey;
alter table public.classes add constraint classes_course_owner_fkey
  foreign key (course_id, owner_id) references public.courses (id, owner_id);
alter table public.classes add constraint classes_teacher_owner_fkey
  foreign key (teacher_id, owner_id) references public.teachers (id, owner_id);

create index courses_owner_id_idx on public.courses (owner_id);
create index teachers_owner_id_idx on public.teachers (owner_id);
create index classes_course_id_idx on public.classes (course_id);
create index classes_teacher_id_idx on public.classes (teacher_id);

create table public.attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  session_date date not null,
  created_at timestamptz not null default now(),
  unique (id, class_id),
  unique (class_id, session_date)
);
create index attendance_sessions_class_date_idx on public.attendance_sessions (class_id, session_date desc);

create table public.attendance_records (
  class_id uuid not null,
  session_id uuid not null,
  student_id uuid not null,
  status text not null check (status in ('presente', 'falta')),
  primary key (session_id, student_id),
  foreign key (session_id, class_id) references public.attendance_sessions (id, class_id) on delete cascade,
  foreign key (student_id, class_id) references public.students (id, class_id) on delete cascade
);
create index attendance_records_class_student_idx on public.attendance_records (class_id, student_id);

alter table public.courses enable row level security;
alter table public.teachers enable row level security;
alter table public.attendance_sessions enable row level security;
alter table public.attendance_records enable row level security;

create policy "Teachers manage their course catalogs" on public.courses
  for all to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "Teachers manage their teacher catalogs" on public.teachers
  for all to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "Teachers manage sessions in their classes" on public.attendance_sessions
  for all to authenticated using (exists (select 1 from public.classes c where c.id = attendance_sessions.class_id and c.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.classes c where c.id = attendance_sessions.class_id and c.owner_id = (select auth.uid())));
create policy "Teachers manage attendance in their classes" on public.attendance_records
  for all to authenticated using (exists (select 1 from public.classes c where c.id = attendance_records.class_id and c.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.classes c where c.id = attendance_records.class_id and c.owner_id = (select auth.uid())));

revoke all on public.courses, public.teachers, public.attendance_sessions, public.attendance_records from anon, public;
grant select, insert, update, delete on public.courses, public.teachers, public.attendance_sessions, public.attendance_records to authenticated;
