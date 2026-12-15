create or replace function public.reschedule_teacher_lessons(p_session_ids uuid[], p_new_date date)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  source_class_id uuid;
  source_teacher_id uuid;
  source_date date;
  selected_count integer;
  checked_count integer := 0;
  lesson record;
  destination_lesson record;
  candidate_date date;
  candidate_step integer;
  candidate_offset integer;
begin
  if auth.uid() is null
    or p_new_date is null
    or p_new_date < (pg_catalog.timezone('America/Sao_Paulo', pg_catalog.now()))::date
    or p_session_ids is null
    or cardinality(p_session_ids) < 1
    or cardinality(p_session_ids) > 50
    or cardinality(p_session_ids) <> (select count(distinct session_id) from unnest(p_session_ids) as ids(session_id))
  then
    raise exception 'Invalid reschedule request.' using errcode = '22023';
  end if;

  select session.class_id, class.teacher_id, session.session_date
    into source_class_id, source_teacher_id, source_date
    from public.attendance_sessions as session
    join public.classes as class on class.id = session.class_id
   where session.id = p_session_ids[1];

  if source_class_id is null
    or source_teacher_id is null
    or not public.can_access_class(source_class_id)
    or p_new_date = source_date
  then
    raise exception 'The source lesson cannot be rescheduled.' using errcode = '42501';
  end if;

  select count(*) into selected_count from unnest(p_session_ids) as ids(session_id);

  for lesson in
    select session.id, session.class_id, session.session_date, class.teacher_id
      from public.attendance_sessions as session
      join public.classes as class on class.id = session.class_id
     where session.id = any(p_session_ids)
     order by session.id
     for update of session
  loop
    checked_count := checked_count + 1;
    if lesson.session_date <> source_date
      or lesson.teacher_id is distinct from source_teacher_id
      or not public.can_access_class(lesson.class_id)
      or exists (
        select 1 from public.attendance_records as attendance
         where attendance.session_id = lesson.id
      )
    then
      raise exception 'One or more selected lessons cannot be rescheduled.' using errcode = '42501';
    end if;
  end loop;

  if checked_count <> selected_count then
    raise exception 'One or more selected lessons cannot be rescheduled.' using errcode = '42501';
  end if;

  for lesson in
    select session.id, session.class_id
      from public.attendance_sessions as session
     where session.id = any(p_session_ids)
     order by session.class_id, session.id
  loop
    select session.id, session.recurring_weekday
      into destination_lesson
      from public.attendance_sessions as session
     where session.class_id = lesson.class_id
       and session.session_date = p_new_date
       and not (session.id = any(p_session_ids))
     for update;

    if not found then
      continue;
    end if;

    if exists (
      select 1 from public.attendance_records as attendance
       where attendance.session_id = destination_lesson.id
    ) then
      raise exception 'An existing lesson on the selected date already has attendance.' using errcode = '55000';
    end if;

    if destination_lesson.recurring_weekday between 1 and 7 then
      candidate_offset := (destination_lesson.recurring_weekday - extract(isodow from p_new_date)::integer + 7) % 7;
      candidate_offset := case when candidate_offset = 0 then 7 else candidate_offset end;
      candidate_date := p_new_date + candidate_offset;
      candidate_step := 7;
    else
      candidate_date := p_new_date + 1;
      candidate_step := 1;
    end if;

    while exists (
      select 1
        from public.attendance_sessions as session
       where session.class_id = lesson.class_id
         and session.session_date = candidate_date
         and session.id <> destination_lesson.id
         and not (session.id = any(p_session_ids))
    ) loop
      candidate_date := candidate_date + candidate_step;
    end loop;

    update public.attendance_sessions
       set session_date = candidate_date,
           holiday_adjusted = false
     where id = destination_lesson.id;
  end loop;

  update public.attendance_sessions
     set session_date = p_new_date,
         holiday_adjusted = false
   where id = any(p_session_ids);

  with affected_classes as (
    select distinct session.class_id
      from public.attendance_sessions as session
     where session.id = any(p_session_ids)
  ), numbered_lessons as (
    select session.id,
           pg_catalog.row_number() over (partition by session.class_id order by session.session_date, session.id)::integer as lesson_number
      from public.attendance_sessions as session
      join affected_classes as affected on affected.class_id = session.class_id
  )
  update public.attendance_sessions as session
     set lesson_number = numbered_lessons.lesson_number
    from numbered_lessons
   where session.id = numbered_lessons.id
     and session.lesson_number is distinct from numbered_lessons.lesson_number;
end;
$$;

revoke all on function public.reschedule_teacher_lessons(uuid[], date) from public, anon;
grant execute on function public.reschedule_teacher_lessons(uuid[], date) to authenticated;
