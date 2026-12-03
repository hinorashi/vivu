do $$
declare
  target_schema text;
  target_table text;
  target_function text;
begin
  foreach target_schema in array array['public', 'vivu_dev', 'vivu_prod']
  loop
    execute format(
      'drop policy if exists "Public profiles are readable" on %I.profiles',
      target_schema
    );
    execute format(
      'drop policy if exists "Users read own profile" on %I.profiles',
      target_schema
    );
    execute format(
      $sql$
        create policy "Users read own profile"
        on %1$I.profiles for select
        to authenticated
        using (id = auth.uid() or %1$I.is_feedback_admin())
      $sql$,
      target_schema
    );

    execute format(
      'revoke all on table %I.profiles from public, anon, authenticated',
      target_schema
    );
    execute format(
      'grant select, update on table %I.profiles to authenticated',
      target_schema
    );

    execute format(
      'revoke all on table %I.admins from public, anon, authenticated',
      target_schema
    );
    execute format(
      'grant select on table %I.admins to authenticated',
      target_schema
    );

    foreach target_table in array array[
      'feedback',
      'feedback_comments'
    ]
    loop
      execute format(
        'revoke all on table %I.%I from public, anon, authenticated',
        target_schema,
        target_table
      );
      execute format(
        'grant select on table %I.%I to anon',
        target_schema,
        target_table
      );
      execute format(
        'grant select, insert, update on table %I.%I to authenticated',
        target_schema,
        target_table
      );
    end loop;

    execute format(
      'revoke all on table %I.feedback_events from public, anon, authenticated',
      target_schema
    );
    execute format(
      'grant select on table %I.feedback_events to authenticated',
      target_schema
    );
    execute format(
      'revoke all on table %I.feedback_comment_events from public, anon, authenticated',
      target_schema
    );
    execute format(
      'grant select on table %I.feedback_comment_events to authenticated',
      target_schema
    );
    execute format(
      'revoke all on table %I.feedback_settings from public, anon, authenticated',
      target_schema
    );
    execute format(
      'grant select on table %I.feedback_settings to authenticated',
      target_schema
    );

    execute format(
      'revoke execute on function %I.is_feedback_admin() from public, anon',
      target_schema
    );
    execute format(
      'grant execute on function %I.is_feedback_admin() to authenticated',
      target_schema
    );

    foreach target_function in array array[
      'handle_new_profile',
      'touch_feedback',
      'log_feedback_status',
      'log_comment_status',
      'set_feedback_author_email',
      'auto_approve_feedback_content'
    ]
    loop
      if to_regprocedure(
        format('%I.%I()', target_schema, target_function)
      ) is not null then
        execute format(
          'revoke all on function %I.%I() from public, anon, authenticated',
          target_schema,
          target_function
        );
      end if;
    end loop;
  end loop;
end;
$$;

do $$
begin
  if to_regprocedure('vivu_dev.rls_auto_enable()') is not null then
    execute 'revoke all on function vivu_dev.rls_auto_enable() '
      || 'from public, anon, authenticated';
  end if;
end;
$$;
