alter table public.classes
  add column weekday_1 smallint,
  add column weekday_2 smallint,
  add column start_time time,
  add column end_time time,
  add constraint classes_schedule_check check (
    (weekday_1 is null and weekday_2 is null and start_time is null and end_time is null)
    or (
      start_time is not null and end_time is not null and end_time > start_time
      and (
        (weekly_lessons = 1 and weekday_1 between 1 and 7 and weekday_2 is null)
        or (weekly_lessons = 2 and weekday_1 between 1 and 7 and weekday_2 between 1 and 7 and weekday_1 <> weekday_2)
      )
    )
  );
