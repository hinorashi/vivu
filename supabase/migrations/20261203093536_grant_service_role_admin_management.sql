do $$
declare
  target_schema text;
begin
  foreach target_schema in array array['vivu_dev', 'vivu_prod']
  loop
    execute format(
      'grant usage on schema %I to service_role',
      target_schema
    );
    execute format(
      'grant select, insert, update, delete on table %I.admins to service_role',
      target_schema
    );
  end loop;
end;
$$;