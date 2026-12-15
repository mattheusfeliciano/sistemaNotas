alter table public.modules
  add column office_component boolean not null default false;

update public.modules as module
set office_component = true
from public.classes as class
where class.id = module.class_id
  and lower(class.course) in ('informática profissional', 'informatica profissional')
  and lower(module.name) in ('word', 'excel', 'powerpoint')
  and module.model = 'prova-trabalhos';
