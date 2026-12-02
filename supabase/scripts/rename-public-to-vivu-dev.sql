begin;

create temporary table vivu_saved_public_functions (
  definition text not null
) on commit drop;

insert into vivu_saved_public_functions (definition)
select pg_get_functiondef(functions.oid)
from pg_proc as functions
join pg_namespace as namespaces on namespaces.oid = functions.pronamespace
where namespaces.nspname = 'public'
  and functions.proname in (
    'delete_my_data',
    'is_feedback_admin',
    'touch_feedback',
    'log_feedback_status',
    'log_comment_status',
    'delete_my_feedback',
    'delete_my_feedback_comment',
    'admin_user_emails'
  );

drop schema if exists vivu_dev cascade;
alter schema public rename to vivu_dev;

create schema public;
grant usage on schema public to anon, authenticated;

do $$
declare
  saved_function text;
begin
  for saved_function in
    select definition from vivu_saved_public_functions
  loop
    execute regexp_replace(saved_function, '\mpublic\M', 'vivu_dev', 'g');
  end loop;
end;
$$;

create or replace function vivu_dev.handle_new_profile()
returns trigger
language plpgsql
security definer
set search_path = vivu_dev, auth
as $$
begin
  insert into vivu_dev.profiles (id, display_name, avatar_url)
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
for each row execute function vivu_dev.handle_new_profile();

commit;
