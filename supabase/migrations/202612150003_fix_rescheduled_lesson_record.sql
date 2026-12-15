-- Reinstala a RPC de 016 com occurrence_no no registro do loop, evitando erro 42703.
create or replace function public.reschedule_teacher_lessons_cascade(p_session_ids uuid[], p_new_date date)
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
  source_lesson_number integer;
  schedule_weekday_1 smallint;
  schedule_weekday_2 smallint;
  fallback_weekday smallint;
  lesson record;
  tail_lesson record;
  next_date date;
  last_date date;
  candidate_weekday integer;
  candidate_is_scheduled boolean;
  is_holiday boolean;
  holiday_was_skipped boolean;
  easter_year integer;
  easter_a integer;
  easter_b integer;
  easter_c integer;
  easter_d integer;
  easter_e integer;
  easter_f integer;
  easter_g integer;
  easter_h integer;
  easter_i integer;
  easter_k integer;
  easter_l integer;
  easter_m integer;
  easter_value integer;
  easter_sunday date;
begin
  if auth.uid() is null
    or p_new_date is null
    or p_new_date < (pg_catalog.timezone('America/Sao_Paulo', pg_catalog.now()))::date
    or p_session_ids is null
    or pg_catalog.cardinality(p_session_ids) < 1
    or pg_catalog.cardinality(p_session_ids) > 50
    or pg_catalog.cardinality(p_session_ids) <> (select count(distinct session_id) from unnest(p_session_ids) as ids(session_id))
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
    or p_new_date <= source_date
  then
    raise exception 'The source lesson cannot be postponed to this date.' using errcode = '42501';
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
    select session.id, session.class_id, session.lesson_number
      from public.attendance_sessions as session
     where session.id = any(p_session_ids)
     order by session.class_id, session.id
  loop
    source_lesson_number := lesson.lesson_number;
    if source_lesson_number is null then
      raise exception 'The lesson calendar must be numbered before rescheduling.' using errcode = '55000';
    end if;

    select class.weekday_1, class.weekday_2
      into schedule_weekday_1, schedule_weekday_2
      from public.classes as class
     where class.id = lesson.class_id;

    if exists (
      select 1
        from public.attendance_sessions as following_lesson
        join public.attendance_records as attendance on attendance.session_id = following_lesson.id
       where following_lesson.class_id = lesson.class_id
         and following_lesson.lesson_number >= source_lesson_number
    ) then
      raise exception 'A lesson from the selected point onward already has attendance.' using errcode = '55000';
    end if;

    if exists (
      select 1 from public.attendance_sessions as previous_lesson
       where previous_lesson.class_id = lesson.class_id
         and previous_lesson.lesson_number < source_lesson_number
         and previous_lesson.session_date = p_new_date
    ) then
      raise exception 'The selected date conflicts with an earlier lesson.' using errcode = '23505';
    end if;

    select session.recurring_weekday
      into fallback_weekday
      from public.attendance_sessions as session
     where session.id = lesson.id;
    fallback_weekday := coalesce(fallback_weekday, extract(isodow from p_new_date)::smallint);

    with tail as (
      select session.id,
             pg_catalog.row_number() over (order by session.lesson_number, session.id)::integer as temporary_slot
        from public.attendance_sessions as session
       where session.class_id = lesson.class_id
         and session.lesson_number >= source_lesson_number
    )
    update public.attendance_sessions as session
       set session_date = date '9900-01-01' + tail.temporary_slot
      from tail
     where session.id = tail.id;

    last_date := null;
    for tail_lesson in
      select session.id, session.lesson_number, session.recurring_weekday, session.occurrence_no
        from public.attendance_sessions as session
       where session.class_id = lesson.class_id
         and session.lesson_number >= source_lesson_number
       order by session.lesson_number, session.id
    loop
      if last_date is null then
        next_date := p_new_date;
        is_holiday := false;
        holiday_was_skipped := false;
      else
        next_date := last_date + 1;
        holiday_was_skipped := false;
        loop
          candidate_weekday := extract(isodow from next_date)::integer;
          candidate_is_scheduled := (schedule_weekday_1 is null and schedule_weekday_2 is null and candidate_weekday = fallback_weekday)
            or candidate_weekday = schedule_weekday_1
            or candidate_weekday = schedule_weekday_2;
          if candidate_is_scheduled then
            is_holiday := pg_catalog.to_char(next_date, 'MM-DD') in ('01-01','04-21','05-01','09-07','10-12','11-02','11-15','11-20','12-25');
            easter_year := extract(year from next_date)::integer;
            easter_a := easter_year % 19;
            easter_b := easter_year / 100;
            easter_c := easter_year % 100;
            easter_d := easter_b / 4;
            easter_e := easter_b % 4;
            easter_f := (easter_b + 8) / 25;
            easter_g := (easter_b - easter_f + 1) / 3;
            easter_h := (19 * easter_a + easter_b - easter_d - easter_g + 15) % 30;
            easter_i := easter_c / 4;
            easter_k := easter_c % 4;
            easter_l := (32 + 2 * easter_e + 2 * easter_i - easter_h - easter_k) % 7;
            easter_m := (easter_a + 11 * easter_h + 22 * easter_l) / 451;
            easter_value := easter_h + easter_l - 7 * easter_m + 114;
            easter_sunday := pg_catalog.make_date(easter_year, easter_value / 31, easter_value % 31 + 1);
            is_holiday := is_holiday or next_date = easter_sunday - 2;
            if not is_holiday then
              exit;
            end if;
            holiday_was_skipped := true;
          end if;
          next_date := next_date + 1;
        end loop;
      end if;

      update public.attendance_sessions
         set session_date = next_date,
             recurring_weekday = case
               when schedule_weekday_1 is null and schedule_weekday_2 is null then fallback_weekday
               else extract(isodow from next_date)::smallint
             end,
             occurrence_no = coalesce(tail_lesson.occurrence_no, 0),
             holiday_adjusted = holiday_was_skipped
       where id = tail_lesson.id;
      last_date := next_date;
    end loop;

    with affected_classes as (
      select session.id, session.class_id, session.session_date,
             pg_catalog.row_number() over (partition by session.class_id order by session.session_date, session.id)::integer as lesson_number
        from public.attendance_sessions as session
       where session.class_id = lesson.class_id
    )
    update public.attendance_sessions as session
       set lesson_number = affected_classes.lesson_number
      from affected_classes
     where session.id = affected_classes.id
       and session.lesson_number is distinct from affected_classes.lesson_number;

    with occurrence_numbers as (
      select session.id,
             (pg_catalog.row_number() over (partition by session.class_id, session.recurring_weekday order by session.session_date, session.id) - 1)::integer as occurrence_no
        from public.attendance_sessions as session
       where session.class_id = lesson.class_id
         and session.recurring_weekday is not null
    )
    update public.attendance_sessions as session
       set occurrence_no = occurrence_numbers.occurrence_no
      from occurrence_numbers
     where session.id = occurrence_numbers.id
       and session.occurrence_no is distinct from occurrence_numbers.occurrence_no;
  end loop;
end;
$$;

revoke all on function public.reschedule_teacher_lessons_cascade(uuid[], date) from public, anon;
grant execute on function public.reschedule_teacher_lessons_cascade(uuid[], date) to authenticated;
