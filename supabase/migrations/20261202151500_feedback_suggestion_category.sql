do $$
declare
  target_schema text;
  constraint_name text;
begin
  foreach target_schema in array array['public', 'vivu_dev', 'vivu_prod']
  loop
    for constraint_name in
      select conname
      from pg_constraint
      where conrelid = to_regclass(format('%I.feedback', target_schema))
        and contype = 'c'
        and pg_get_constraintdef(oid) ilike '%category%'
    loop
      execute format(
        'alter table %1$I.feedback drop constraint %2$I',
        target_schema,
        constraint_name
      );
    end loop;
    execute format(
      $sql$
        alter table %1$I.feedback
        add constraint feedback_category_check
        check (category in ('general', 'suggestion', 'missing', 'position', 'model', 'source', 'bug'))
      $sql$,
      target_schema
    );
  end loop;
end;
$$;
