alter table public.classes add column start_date date;

alter table public.attendance_sessions
  add column lesson_number integer,
  add column recurring_weekday smallint,
  add column occurrence_no integer,
  add column holiday_adjusted boolean not null default false,
  add constraint attendance_sessions_lesson_number_check check (lesson_number is null or lesson_number > 0),
  add constraint attendance_sessions_recurring_slot_check check (
    (recurring_weekday is null and occurrence_no is null)
    or (recurring_weekday is not null and occurrence_no is not null and recurring_weekday between 1 and 7 and occurrence_no >= 0)
  );

create index attendance_sessions_class_lesson_number_idx
  on public.attendance_sessions (class_id, lesson_number)
  where lesson_number is not null;
