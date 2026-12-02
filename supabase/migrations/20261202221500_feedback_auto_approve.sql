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

  if coalesce(enabled, false) and new.status = 'pending' then
    execute format(
      'update %I.%I set status = ''approved'' where id = $1 and status = ''pending''',
      TG_TABLE_SCHEMA,
      TG_TABLE_NAME
    )
    using new.id;
  end if;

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
      $sql$
        create table if not exists %1$I.feedback_settings (
          id smallint primary key check (id = 1),
          auto_approve boolean not null default false,
          updated_at timestamptz not null default now(),
          updated_by uuid references auth.users(id) on delete set null
        )
      $sql$,
      target_schema
    );
    execute format(
      'insert into %I.feedback_settings (id, auto_approve) '
      'values (1, false) on conflict (id) do nothing',
      target_schema
    );
    execute format(
      'alter table %I.feedback_settings enable row level security',
      target_schema
    );
    execute format(
      'drop policy if exists "Admins read feedback settings" on %I.feedback_settings',
      target_schema
    );
    execute format(
      $sql$
        create policy "Admins read feedback settings"
        on %1$I.feedback_settings for select
        to authenticated
        using (%1$I.is_feedback_admin())
      $sql$,
      target_schema
    );
    execute format(
      'grant select on %I.feedback_settings to authenticated',
      target_schema
    );

    execute format(
      $sql$
        create or replace function %1$I.set_feedback_auto_approve(enabled boolean)
        returns boolean
        language plpgsql
        security definer
        set search_path = %1$I
        as $function$
        begin
          if not %1$I.is_feedback_admin() then
            raise exception 'Bạn không có quyền quản trị.';
          end if;

          insert into %1$I.feedback_settings (id, auto_approve, updated_at, updated_by)
          values (1, enabled, now(), auth.uid())
          on conflict (id) do update
            set auto_approve = excluded.auto_approve,
                updated_at = excluded.updated_at,
                updated_by = excluded.updated_by;

          return enabled;
        end;
        $function$
      $sql$,
      target_schema
    );
    execute format(
      'revoke all on function %I.set_feedback_auto_approve(boolean) from public, anon',
      target_schema
    );
    execute format(
      'grant execute on function %I.set_feedback_auto_approve(boolean) to authenticated',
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
