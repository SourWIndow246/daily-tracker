alter table public.step_logs drop constraint step_logs_source_check,
  add constraint step_logs_source_check check (source in ('manual', 'health-connect', 'phone-sensor'));
