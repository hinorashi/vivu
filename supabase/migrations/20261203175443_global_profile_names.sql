do $$
declare
  target_schema text;
begin
  foreach target_schema in array array['public', 'vivu_dev', 'vivu_prod']
  loop
    execute format(
      'alter table %I.profiles add column if not exists online_anonymous boolean not null default false',
      target_schema
    );

    execute format(
      $sql$
        create or replace function %1$I.public_profile_names(user_ids uuid[])
        returns table (
          id uuid,
          display_name text,
          anonymous_name text
        )
        language sql
        stable
        security definer
        set search_path = %1$I, pg_temp
        as $function$
          select profile.id, profile.display_name, profile.anonymous_name
          from %1$I.profiles as profile
          where cardinality(user_ids) between 1 and 500
            and profile.id = any(user_ids)
        $function$
      $sql$,
      target_schema
    );
    execute format(
      'revoke all on function %I.public_profile_names(uuid[]) from public, anon, authenticated',
      target_schema
    );
    execute format(
      'grant execute on function %I.public_profile_names(uuid[]) to anon, authenticated',
      target_schema
    );
  end loop;
end;
$$;

create or replace function public.handle_new_profile()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $function$
declare
  target_schema text;
  provider_name text := public.provider_display_name(new.raw_user_meta_data, new.email);
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    provider_name,
    nullif(new.raw_user_meta_data ->> 'avatar_url', '')
  )
  on conflict (id) do update
    set avatar_url = excluded.avatar_url;

  foreach target_schema in array array['vivu_dev', 'vivu_prod']
  loop
    execute format(
      $sql$
        insert into %I.profiles (id, display_name, avatar_url)
        values ($1, $2, $3)
        on conflict (id) do update
          set avatar_url = excluded.avatar_url
      $sql$,
      target_schema
    ) using
      new.id,
      provider_name,
      nullif(new.raw_user_meta_data ->> 'avatar_url', '');
  end loop;
  return new;
end;
$function$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert or update on auth.users
for each row execute function public.handle_new_profile();