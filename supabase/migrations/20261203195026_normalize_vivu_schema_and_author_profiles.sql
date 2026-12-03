do $$
declare
  source_schema text;
  candidate_schema text;
  candidate_active boolean;
  definition text;
  active_schemas text[] := array[]::text[];
  table_name text;
  row_count bigint;
begin
  create temporary table if not exists vivu_saved_functions (
    definition text not null
  ) on commit drop;

  if to_regnamespace('vivu') is null then
    foreach candidate_schema in array array['vivu_dev', 'vivu_prod']
    loop
      if to_regnamespace(candidate_schema) is null then
        continue;
      end if;

      candidate_active := false;
      foreach table_name in array array[
        'admins',
        'feedback',
        'feedback_comments',
        'feedback_events',
        'feedback_comment_events',
        'visit_daily',
        'visit_visitors',
        'visit_sessions',
        'tour_sessions'
      ]
      loop
        if to_regclass(format('%I.%I', candidate_schema, table_name)) is null then
          continue;
        end if;
        execute format(
          'select count(*) from %I.%I',
          candidate_schema,
          table_name
        ) into row_count;
        if row_count > 0 then
          candidate_active := true;
          exit;
        end if;
      end loop;

      if not candidate_active
        and to_regclass(format('%I.feedback_settings', candidate_schema)) is not null then
        execute format(
          $sql$
            select exists (
              select 1
              from %I.feedback_settings
              where id = 1
                and (auto_approve or updated_by is not null)
            )
          $sql$,
          candidate_schema
        ) into candidate_active;
      end if;

      if not candidate_active
        and to_regclass(format('%I.profiles', candidate_schema)) is not null then
        execute format(
          $sql$
            select exists (
              select 1
              from %I.profiles as profile
              join auth.users as users on users.id = profile.id
              where profile.anonymous_name is not null
                or profile.online_anonymous
                or profile.display_name is distinct from
                  public.provider_display_name(users.raw_user_meta_data, users.email)
            )
          $sql$,
          candidate_schema
        ) into candidate_active;
      end if;

      if candidate_active then
        active_schemas := array_append(active_schemas, candidate_schema);
      end if;
    end loop;

    if cardinality(active_schemas) > 1 then
      raise exception
        'Không thể tự chọn schema nguồn: cả % đều có dữ liệu nghiệp vụ. Xác nhận nguồn dữ liệu trước khi migrate.',
        array_to_string(active_schemas, ' và ');
    end if;

    source_schema := coalesce(
      nullif(active_schemas[1], ''),
      case
        when to_regnamespace('vivu_dev') is not null then 'vivu_dev'
        when to_regnamespace('vivu_prod') is not null then 'vivu_prod'
      end
    );

    if source_schema is null then
      raise exception 'Không tìm thấy schema vivu_dev hoặc vivu_prod để migrate.';
    end if;

    insert into vivu_saved_functions (definition)
    select pg_get_functiondef(functions.oid)
    from pg_proc as functions
    join pg_namespace as namespaces on namespaces.oid = functions.pronamespace
    where namespaces.nspname = source_schema;

    execute format('alter schema %I rename to vivu', source_schema);

    for definition in
      select saved.definition
      from vivu_saved_functions as saved
    loop
      execute regexp_replace(
        definition,
        format('\m%s\M', source_schema),
        'vivu',
        'g'
      );
    end loop;
  elsif to_regnamespace('vivu_dev') is not null
    or to_regnamespace('vivu_prod') is not null then
    raise exception
      'Schema vivu đã tồn tại nhưng schema môi trường cũ chưa được gỡ. Hãy xử lý migration bị dở tay trước khi chạy tiếp.';
  end if;

  if source_schema is not null then
    execute 'drop schema if exists vivu_dev cascade';
    execute 'drop schema if exists vivu_prod cascade';
  end if;
end;
$$;

grant usage on schema vivu to anon, authenticated, service_role;

create or replace function vivu.provider_display_name(
  provider_metadata jsonb,
  provider_email text default null
)
returns text
language sql
immutable
set search_path = vivu, pg_temp
as $function$
  select left(
    coalesce(
      nullif(
        regexp_replace(
          concat_ws(
            ' ',
            coalesce(
              nullif(provider_metadata ->> 'family_name', ''),
              nullif(provider_metadata ->> 'last_name', ''),
              nullif(provider_metadata ->> 'surname', '')
            ),
            coalesce(
              nullif(provider_metadata ->> 'given_name', ''),
              nullif(provider_metadata ->> 'first_name', '')
            )
          ),
          '\s+',
          ' ',
          'g'
        ),
        ''
      ),
      nullif(provider_metadata ->> 'full_name', ''),
      nullif(provider_metadata ->> 'name', ''),
      nullif(split_part(provider_email, '@', 1), ''),
      'Người dùng Vi Vu'
    ),
    120
  );
$function$;

revoke all on function vivu.provider_display_name(jsonb, text)
from public, anon, authenticated;

create or replace function vivu.handle_new_profile()
returns trigger
language plpgsql
security definer
set search_path = vivu, auth, pg_temp
as $function$
declare
  provider_name text := vivu.provider_display_name(new.raw_user_meta_data, new.email);
begin
  insert into vivu.profiles (id, display_name, avatar_url)
  values (
    new.id,
    provider_name,
    nullif(new.raw_user_meta_data ->> 'avatar_url', '')
  )
  on conflict (id) do update
    set avatar_url = excluded.avatar_url;
  return new;
end;
$function$;

revoke all on function vivu.handle_new_profile()
from public, anon, authenticated;

create or replace function vivu.auto_approve_feedback_content()
returns trigger
language plpgsql
security definer
set search_path = vivu, pg_temp
as $function$
declare
  enabled boolean := false;
begin
  if (select auth.uid()) is null
    or new.author_id is distinct from (select auth.uid()) then
    return new;
  end if;

  select settings.auto_approve
  into enabled
  from vivu.feedback_settings as settings
  where settings.id = 1;

  execute format(
    'update %I.%I '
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
$function$;

revoke all on function vivu.auto_approve_feedback_content()
from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert or update on auth.users
for each row execute function vivu.handle_new_profile();

drop trigger if exists feedback_set_author_email on vivu.feedback;
drop trigger if exists feedback_comment_set_author_email on vivu.feedback_comments;

alter table vivu.feedback
  drop column if exists author_name,
  drop column if exists author_email,
  drop column if exists anonymous_name;

alter table vivu.feedback_comments
  drop column if exists author_name,
  drop column if exists author_email,
  drop column if exists anonymous_name;

drop trigger if exists feedback_auto_approve_on_insert on vivu.feedback;
create trigger feedback_auto_approve_on_insert
after insert on vivu.feedback
for each row execute function vivu.auto_approve_feedback_content();

drop trigger if exists feedback_comment_auto_approve_on_insert on vivu.feedback_comments;
create trigger feedback_comment_auto_approve_on_insert
after insert on vivu.feedback_comments
for each row execute function vivu.auto_approve_feedback_content();

create or replace function vivu.is_feedback_admin()
returns boolean
language sql
stable
security definer
set search_path = vivu, pg_temp
as $function$
  select exists (
    select 1
    from vivu.admins
    where user_id = (select auth.uid())
  );
$function$;

revoke all on function vivu.is_feedback_admin() from public, anon;
grant execute on function vivu.is_feedback_admin() to authenticated;

drop function if exists vivu.public_profile_names(uuid[]);
create function vivu.public_profile_names(user_ids uuid[])
returns table (
  id uuid,
  display_name text,
  anonymous_name text,
  email text
)
language sql
stable
security definer
set search_path = vivu, auth, pg_temp
as $function$
  select
    profile.id,
    profile.display_name,
    profile.anonymous_name,
    case
      when profile.id = (select auth.uid())
        or (select vivu.is_feedback_admin())
        or exists (
          select 1
          from vivu.feedback as feedback
          where feedback.author_id = profile.id
            and feedback.is_anonymous = false
            and feedback.deleted_at is null
            and feedback.visibility = 'public'
            and feedback.status in ('approved', 'resolved')
        )
        or exists (
          select 1
          from vivu.feedback_comments as comment
          join vivu.feedback as feedback on feedback.id = comment.feedback_id
          where comment.author_id = profile.id
            and comment.is_anonymous = false
            and comment.deleted_at is null
            and comment.status = 'approved'
            and feedback.deleted_at is null
            and feedback.visibility = 'public'
            and feedback.status in ('approved', 'resolved')
        )
      then users.email::text
    end as email
  from vivu.profiles as profile
  join auth.users as users on users.id = profile.id
  where cardinality(user_ids) between 1 and 500
    and profile.id = any(user_ids);
$function$;

revoke all on function vivu.public_profile_names(uuid[])
from public, anon, authenticated;
grant execute on function vivu.public_profile_names(uuid[])
to anon, authenticated;

drop policy if exists "Users read own profile" on vivu.profiles;
create policy "Users read own profile"
on vivu.profiles for select
to authenticated
using (
  id = (select auth.uid())
  or (select vivu.is_feedback_admin())
);

drop policy if exists "Users update own profile" on vivu.profiles;
create policy "Users update own profile"
on vivu.profiles for update
to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

drop policy if exists "Admins read own membership" on vivu.admins;
create policy "Admins read own membership"
on vivu.admins for select
to authenticated
using (
  user_id = (select auth.uid())
  or (select vivu.is_feedback_admin())
);

drop policy if exists "Public approved feedback is readable" on vivu.feedback;
create policy "Public approved feedback is readable"
on vivu.feedback for select
to anon, authenticated
using (
  deleted_at is null
  and visibility = 'public'
  and status in ('approved', 'resolved')
);

drop policy if exists "Users read own feedback" on vivu.feedback;
create policy "Users read own feedback"
on vivu.feedback for select
to authenticated
using (
  author_id = (select auth.uid())
  and deleted_at is null
);

drop policy if exists "Admins read all feedback" on vivu.feedback;
create policy "Admins read all feedback"
on vivu.feedback for select
to authenticated
using ((select vivu.is_feedback_admin()));

drop policy if exists "Authenticated users create pending feedback" on vivu.feedback;
create policy "Authenticated users create pending feedback"
on vivu.feedback for insert
to authenticated
with check (
  author_id = (select auth.uid())
  and status = 'pending'
);

drop policy if exists "Admins moderate feedback" on vivu.feedback;
create policy "Admins moderate feedback"
on vivu.feedback for update
to authenticated
using ((select vivu.is_feedback_admin()))
with check ((select vivu.is_feedback_admin()));

drop policy if exists "Approved comments are readable" on vivu.feedback_comments;
create policy "Approved comments are readable"
on vivu.feedback_comments for select
to anon, authenticated
using (
  deleted_at is null
  and status = 'approved'
  and exists (
    select 1
    from vivu.feedback as feedback
    where feedback.id = feedback_id
      and feedback.deleted_at is null
      and feedback.visibility = 'public'
      and feedback.status in ('approved', 'resolved')
  )
);

drop policy if exists "Users read own comments" on vivu.feedback_comments;
create policy "Users read own comments"
on vivu.feedback_comments for select
to authenticated
using (
  author_id = (select auth.uid())
  and deleted_at is null
);

drop policy if exists "Admins read all comments" on vivu.feedback_comments;
create policy "Admins read all comments"
on vivu.feedback_comments for select
to authenticated
using ((select vivu.is_feedback_admin()));

drop policy if exists "Authenticated users comment on public feedback" on vivu.feedback_comments;
create policy "Authenticated users comment on public feedback"
on vivu.feedback_comments for insert
to authenticated
with check (
  author_id = (select auth.uid())
  and status = 'pending'
  and exists (
    select 1
    from vivu.feedback as feedback
    where feedback.id = feedback_id
      and feedback.deleted_at is null
      and feedback.visibility = 'public'
      and feedback.status in ('approved', 'resolved')
  )
);

drop policy if exists "Admins moderate comments" on vivu.feedback_comments;
create policy "Admins moderate comments"
on vivu.feedback_comments for update
to authenticated
using ((select vivu.is_feedback_admin()))
with check ((select vivu.is_feedback_admin()));

drop policy if exists "Admins read moderation events" on vivu.feedback_events;
create policy "Admins read moderation events"
on vivu.feedback_events for select
to authenticated
using ((select vivu.is_feedback_admin()));

drop policy if exists "Admins read comment moderation events" on vivu.feedback_comment_events;
create policy "Admins read comment moderation events"
on vivu.feedback_comment_events for select
to authenticated
using ((select vivu.is_feedback_admin()));

drop policy if exists "Admins read feedback settings" on vivu.feedback_settings;
create policy "Admins read feedback settings"
on vivu.feedback_settings for select
to authenticated
using ((select vivu.is_feedback_admin()));

drop policy if exists "Admins can read tour sessions" on vivu.tour_sessions;
create policy "Admins can read tour sessions"
on vivu.tour_sessions for select
to authenticated
using ((select vivu.is_feedback_admin()));

revoke all on table vivu.profiles from public, anon, authenticated;
grant select, update on table vivu.profiles to authenticated;

revoke all on table vivu.admins from public, anon, authenticated;
grant select on table vivu.admins to authenticated;
grant select, insert, update, delete on table vivu.admins to service_role;

revoke all on table vivu.feedback from public, anon, authenticated;
grant select on table vivu.feedback to anon;
grant select, insert, update on table vivu.feedback to authenticated;

revoke all on table vivu.feedback_comments from public, anon, authenticated;
grant select on table vivu.feedback_comments to anon;
grant select, insert, update on table vivu.feedback_comments to authenticated;

revoke all on table vivu.feedback_events from public, anon, authenticated;
grant select on table vivu.feedback_events to authenticated;
revoke all on table vivu.feedback_comment_events from public, anon, authenticated;
grant select on table vivu.feedback_comment_events to authenticated;
revoke all on table vivu.feedback_settings from public, anon, authenticated;
grant select on table vivu.feedback_settings to authenticated;

drop table if exists public.feedback_comment_events cascade;
drop table if exists public.feedback_events cascade;
drop table if exists public.feedback_comments cascade;
drop table if exists public.feedback cascade;
drop table if exists public.feedback_settings cascade;
drop table if exists public.admins cascade;
drop table if exists public.profiles cascade;
drop table if exists public.tour_sessions cascade;
drop table if exists public.visit_sessions cascade;
drop table if exists public.visit_visitors cascade;
drop table if exists public.visit_daily cascade;
drop table if exists public.visit_totals cascade;

do $$
declare
  obsolete_function record;
begin
  for obsolete_function in
    select
      functions.proname,
      pg_get_function_identity_arguments(functions.oid) as arguments
    from pg_proc as functions
    join pg_namespace as namespaces on namespaces.oid = functions.pronamespace
    where namespaces.nspname = 'public'
      and functions.proname in (
        'provider_display_name',
        'handle_new_profile',
        'auto_approve_feedback_content',
        'set_feedback_author_email',
        'delete_my_data',
        'is_feedback_admin',
        'touch_feedback',
        'log_feedback_status',
        'log_comment_status',
        'delete_my_feedback',
        'delete_my_feedback_comment',
        'admin_user_emails',
        'admin_contact_emails',
        'set_feedback_auto_approve',
        'public_profile_names',
        'record_visit',
        'visit_stats',
        'admin_visit_series',
        'normalize_tour_session',
        'admin_tour_stats',
        'admin_tour_series',
        'install_vivu_environment'
      )
  loop
    execute format(
      'drop routine if exists public.%I(%s) cascade',
      obsolete_function.proname,
      obsolete_function.arguments
    );
  end loop;
end;
$$;