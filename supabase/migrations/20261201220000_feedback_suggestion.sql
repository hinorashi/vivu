alter table public.feedback
  add column if not exists suggestion text not null default '';

alter table public.feedback
  drop constraint if exists feedback_suggestion_length;

alter table public.feedback
  add constraint feedback_suggestion_length
  check (char_length(suggestion) <= 2000);
