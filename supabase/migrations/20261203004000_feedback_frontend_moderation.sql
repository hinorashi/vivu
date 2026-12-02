create or replace function public.auto_approve_feedback_content()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  enabled boolean := false;
begin
  if auth.uid() is null or new.author_id is distinct from auth.uid() then
    return new;
  end if;

  execute format(
    'select auto_approve from %I.feedback_settings where id = 1',
    TG_TABLE_SCHEMA
  )
  into enabled;

  execute format(
    'update %1$I.%2$I '
    'set status = case when $2 and status = ''pending'' '
    'and cardinality(moderation_reasons) = 0 then ''approved'' else status end, '
    'moderation_checked_at = $3 '
    'where id = $1',
    TG_TABLE_SCHEMA,
    TG_TABLE_NAME
  )
  using new.id, coalesce(enabled, false), now();

  return new;
end;
$$;

revoke all on function public.auto_approve_feedback_content() from public, anon, authenticated;

do $$
declare
  target_schema text;
begin
  foreach target_schema in array array['public', 'vivu_dev', 'vivu_prod']
  loop
    execute format(
      'alter table %I.feedback '
      'add column if not exists moderation_reasons text[] not null default ''{}'', '
      'add column if not exists moderation_checked_at timestamptz',
      target_schema
    );
    execute format(
      'alter table %I.feedback_comments '
      'add column if not exists moderation_reasons text[] not null default ''{}'', '
      'add column if not exists moderation_checked_at timestamptz',
      target_schema
    );
    execute format(
      'drop trigger if exists feedback_auto_approve_on_insert on %I.feedback',
      target_schema
    );
    execute format(
      'create trigger feedback_auto_approve_on_insert '
      'after insert on %1$I.feedback '
      'for each row execute function public.auto_approve_feedback_content()',
      target_schema
    );
    execute format(
      'drop trigger if exists feedback_comment_auto_approve_on_insert on %I.feedback_comments',
      target_schema
    );
    execute format(
      'create trigger feedback_comment_auto_approve_on_insert '
      'after insert on %1$I.feedback_comments '
      'for each row execute function public.auto_approve_feedback_content()',
      target_schema
    );
  end loop;
end;
$$;
