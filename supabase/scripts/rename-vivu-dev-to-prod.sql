begin;

create temporary table vivu_saved_functions (
  definition text not null
) on commit drop;

insert into vivu_saved_functions (definition)
select pg_get_functiondef(functions.oid)
from pg_proc as functions
join pg_namespace as namespaces on namespaces.oid = functions.pronamespace
where namespaces.nspname = 'vivu_dev';

drop schema vivu_prod cascade;
alter schema vivu_dev rename to vivu_prod;

do $$
declare
  saved_function text;
begin
  for saved_function in
    select definition from vivu_saved_functions
  loop
    execute replace(saved_function, 'vivu_dev', 'vivu_prod');
  end loop;
end;
$$;

create or replace function public.handle_new_profile()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.raw_user_meta_data ->> 'name', ''),
      'Người dùng Vi Vu'
    ),
    nullif(new.raw_user_meta_data ->> 'avatar_url', '')
  )
  on conflict (id) do update
    set display_name = excluded.display_name,
        avatar_url = excluded.avatar_url;

  insert into vivu_prod.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.raw_user_meta_data ->> 'name', ''),
      'Người dùng Vi Vu'
    ),
    nullif(new.raw_user_meta_data ->> 'avatar_url', '')
  )
  on conflict (id) do update
    set display_name = excluded.display_name,
        avatar_url = excluded.avatar_url;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert or update on auth.users
for each row execute function public.handle_new_profile();

commit;
