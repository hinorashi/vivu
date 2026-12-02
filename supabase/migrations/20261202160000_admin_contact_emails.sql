do $$
declare
  target_schema text;
begin
  foreach target_schema in array array['public', 'vivu_dev', 'vivu_prod']
  loop
    execute format(
      $sql$
        create or replace function %1$I.admin_contact_emails()
        returns table (email text)
        language sql
        stable
        security definer
        set search_path = %1$I, auth
        as $function$
          select distinct coalesce(users.email, '')::text
          from %1$I.admins as admins
          join auth.users as users on users.id = admins.user_id
          where coalesce(users.email, '') <> ''
        $function$
      $sql$,
      target_schema
    );
    execute format(
      'revoke all on function %1$I.admin_contact_emails() from public, anon',
      target_schema
    );
    execute format(
      'grant execute on function %1$I.admin_contact_emails() to authenticated',
      target_schema
    );
  end loop;
end;
$$;
