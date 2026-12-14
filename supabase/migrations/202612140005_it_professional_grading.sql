alter table public.modules
  drop constraint modules_model_check;

alter table public.modules
  add constraint modules_model_check
  check (model in ('prova-trabalhos', 'projeto', 'teorica-pratica', 'nota-unica', 'office'));

alter table public.module_grades
  add column single_grade numeric(4, 2) check (single_grade between 0 and 10),
  add column word_grade numeric(4, 2) check (word_grade between 0 and 10),
  add column excel_grade numeric(4, 2) check (excel_grade between 0 and 10),
  add column powerpoint_grade numeric(4, 2) check (powerpoint_grade between 0 and 10);
