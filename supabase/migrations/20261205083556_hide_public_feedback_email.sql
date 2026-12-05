drop function if exists vivu.public_profile_names(uuid[]);

create function vivu.public_profile_names(user_ids uuid[])
returns table (
  id uuid,
  display_name text,
  anonymous_name text
)
language sql
stable
security definer
set search_path = vivu, pg_temp
as $function$
  select
    profile.id,
    profile.display_name,
    profile.anonymous_name
  from vivu.profiles as profile
  where cardinality(user_ids) between 1 and 500
    and profile.id = any(user_ids);
$function$;

revoke all on function vivu.public_profile_names(uuid[])
from public, anon, authenticated;

grant execute on function vivu.public_profile_names(uuid[])
to anon, authenticated;
