create schema if not exists vivu_dev;
create schema if not exists vivu_prod;

grant usage on schema vivu_dev to anon, authenticated;
grant usage on schema vivu_prod to anon, authenticated;

create or replace function public.install_vivu_environment(target_schema text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  policy record;
begin
  if target_schema not in ('vivu_dev', 'vivu_prod') then
    raise exception 'Schema môi trường không hợp lệ: %', target_schema;
  end if;

  execute format(
    'create table if not exists %I.profiles (like public.profiles including all)',
    target_schema
  );
  execute format(
    'alter table %I.profiles drop constraint if exists profiles_id_fkey',
    target_schema
  );
  execute format(
    'alter table %I.profiles add constraint profiles_id_fkey '
    'foreign key (id) references auth.users(id) on delete cascade',
    target_schema
  );
  execute format(
    'create table if not exists %I.admins (like public.admins including all)',
    target_schema
  );
  execute format(
    'alter table %I.admins drop constraint if exists admins_user_id_fkey',
    target_schema
  );
  execute format(
    'alter table %I.admins add constraint admins_user_id_fkey '
    'foreign key (user_id) references auth.users(id) on delete cascade',
    target_schema
  );
  execute format(
    'create table if not exists %I.feedback (like public.feedback including all)',
    target_schema
  );
  execute format(
    'alter table %I.feedback drop constraint if exists feedback_author_id_fkey',
    target_schema
  );
  execute format(
    'alter table %I.feedback add constraint feedback_author_id_fkey '
    'foreign key (author_id) references %I.profiles(id) on delete cascade',
    target_schema,
    target_schema
  );
  execute format(
    'alter table %I.feedback drop constraint if exists feedback_deleted_by_fkey',
    target_schema
  );
  execute format(
    'alter table %I.feedback add constraint feedback_deleted_by_fkey '
    'foreign key (deleted_by) references auth.users(id) on delete set null',
    target_schema
  );
  execute format(
    'create table if not exists %I.feedback_comments (like public.feedback_comments including all)',
    target_schema
  );
  execute format(
    'alter table %I.feedback_comments '
    'drop constraint if exists feedback_comments_feedback_id_fkey',
    target_schema
  );
  execute format(
    'alter table %I.feedback_comments add constraint feedback_comments_feedback_id_fkey '
    'foreign key (feedback_id) references %I.feedback(id) on delete cascade',
    target_schema,
    target_schema
  );
  execute format(
    'alter table %I.feedback_comments '
    'drop constraint if exists feedback_comments_author_id_fkey',
    target_schema
  );
  execute format(
    'alter table %I.feedback_comments add constraint feedback_comments_author_id_fkey '
    'foreign key (author_id) references %I.profiles(id) on delete cascade',
    target_schema,
    target_schema
  );
  execute format(
    'alter table %I.feedback_comments '
    'drop constraint if exists feedback_comments_deleted_by_fkey',
    target_schema
  );
  execute format(
    'alter table %I.feedback_comments add constraint feedback_comments_deleted_by_fkey '
    'foreign key (deleted_by) references auth.users(id) on delete set null',
    target_schema
  );
  execute format(
    'create table if not exists %I.feedback_events (like public.feedback_events including all)',
    target_schema
  );
  execute format(
    'alter table %I.feedback_events '
    'drop constraint if exists feedback_events_feedback_id_fkey',
    target_schema
  );
  execute format(
    'alter table %I.feedback_events add constraint feedback_events_feedback_id_fkey '
    'foreign key (feedback_id) references %I.feedback(id) on delete cascade',
    target_schema,
    target_schema
  );
  execute format(
    'alter table %I.feedback_events '
    'drop constraint if exists feedback_events_actor_id_fkey',
    target_schema
  );
  execute format(
    'alter table %I.feedback_events add constraint feedback_events_actor_id_fkey '
    'foreign key (actor_id) references auth.users(id) on delete set null',
    target_schema
  );
  execute format(
    'create table if not exists %I.feedback_comment_events '
    '(like public.feedback_comment_events including all)',
    target_schema
  );
  execute format(
    'alter table %I.feedback_comment_events '
    'drop constraint if exists feedback_comment_events_comment_id_fkey',
    target_schema
  );
  execute format(
    'alter table %I.feedback_comment_events '
    'drop constraint if exists feedback_comment_events_actor_id_fkey',
    target_schema
  );
  execute format(
    'alter table %I.feedback_comment_events add constraint '
    'feedback_comment_events_comment_id_fkey '
    'foreign key (comment_id) references %I.feedback_comments(id) on delete cascade',
    target_schema,
    target_schema
  );
  execute format(
    'alter table %I.feedback_comment_events add constraint '
    'feedback_comment_events_actor_id_fkey '
    'foreign key (actor_id) references auth.users(id) on delete set null',
    target_schema
  );

  execute format(
    $sql$
      create or replace function %1$I.is_feedback_admin()
      returns boolean
      language sql
      stable
      security definer
      set search_path = %1$I
      as $function$
        select exists (
          select 1 from %1$I.admins
          where user_id = auth.uid()
        );
      $function$
    $sql$,
    target_schema
  );

  execute format(
    $sql$
      create or replace function %1$I.touch_feedback()
      returns trigger
      language plpgsql
      security definer
      set search_path = %1$I
      as $function$
      begin
        new.updated_at = now();
        return new;
      end;
      $function$
    $sql$,
    target_schema
  );
  execute format('drop trigger if exists feedback_updated_at on %I.feedback', target_schema);
  execute format(
    'create trigger feedback_updated_at before update on %1$I.feedback '
    'for each row execute function %1$I.touch_feedback()',
    target_schema
  );

  execute format(
    $sql$
      create or replace function %1$I.log_feedback_status()
      returns trigger
      language plpgsql
      security definer
      set search_path = %1$I
      as $function$
      begin
        if old.deleted_at is null and new.deleted_at is not null then
          insert into %1$I.feedback_events (feedback_id, actor_id, action)
          values (new.id, auth.uid(), 'deleted');
        elsif old.status is distinct from new.status
          and new.status in ('pending', 'approved', 'rejected', 'resolved') then
          insert into %1$I.feedback_events (feedback_id, actor_id, action)
          values (new.id, auth.uid(), new.status);
        end if;
        return new;
      end;
      $function$
    $sql$,
    target_schema
  );
  execute format('drop trigger if exists feedback_status_log on %I.feedback', target_schema);
  execute format(
    'create trigger feedback_status_log '
    'after update of status, deleted_at on %1$I.feedback '
    'for each row execute function %1$I.log_feedback_status()',
    target_schema
  );

  execute format(
    $sql$
      create or replace function %1$I.log_comment_status()
      returns trigger
      language plpgsql
      security definer
      set search_path = %1$I
      as $function$
      begin
        if old.deleted_at is null and new.deleted_at is not null then
          insert into %1$I.feedback_comment_events (comment_id, actor_id, action)
          values (new.id, auth.uid(), 'deleted');
        elsif old.status is distinct from new.status
          and new.status in ('pending', 'approved', 'rejected') then
          insert into %1$I.feedback_comment_events (comment_id, actor_id, action)
          values (new.id, auth.uid(), new.status);
        end if;
        return new;
      end;
      $function$
    $sql$,
    target_schema
  );
  execute format(
    'drop trigger if exists feedback_comment_status_log on %I.feedback_comments',
    target_schema
  );
  execute format(
    'create trigger feedback_comment_status_log '
    'after update of status, deleted_at on %1$I.feedback_comments '
    'for each row execute function %1$I.log_comment_status()',
    target_schema
  );

  execute format(
    $sql$
      create or replace function %1$I.delete_my_data()
      returns void
      language plpgsql
      security definer
      set search_path = %1$I, auth
      as $function$
      declare
        current_user_id uuid := auth.uid();
      begin
        if current_user_id is null then
          raise exception 'Bạn cần đăng nhập để xóa dữ liệu.';
        end if;
        delete from auth.users where id = current_user_id;
      end;
      $function$
    $sql$,
    target_schema
  );

  execute format(
    $sql$
      create or replace function %1$I.delete_my_feedback(target_id uuid)
      returns void
      language plpgsql
      security definer
      set search_path = %1$I
      as $function$
      begin
        if auth.uid() is null then
          raise exception 'Bạn cần đăng nhập để xóa góp ý.';
        end if;
        update %1$I.feedback
        set deleted_at = now(), deleted_by = auth.uid()
        where id = target_id
          and author_id = auth.uid()
          and deleted_at is null;
        if not found then
          raise exception 'Không tìm thấy góp ý của bạn.';
        end if;
      end;
      $function$
    $sql$,
    target_schema
  );

  execute format(
    $sql$
      create or replace function %1$I.delete_my_feedback_comment(target_id uuid)
      returns void
      language plpgsql
      security definer
      set search_path = %1$I
      as $function$
      begin
        if auth.uid() is null then
          raise exception 'Bạn cần đăng nhập để xóa bình luận.';
        end if;
        update %1$I.feedback_comments
        set deleted_at = now(), deleted_by = auth.uid()
        where id = target_id
          and author_id = auth.uid()
          and deleted_at is null;
        if not found then
          raise exception 'Không tìm thấy bình luận của bạn.';
        end if;
      end;
      $function$
    $sql$,
    target_schema
  );

  execute format(
    $sql$
      create or replace function %1$I.admin_user_emails(user_ids uuid[])
      returns table (id uuid, email text)
      language plpgsql
      stable
      security definer
      set search_path = %1$I, auth
      as $function$
      begin
        if not %1$I.is_feedback_admin() then
          raise exception 'Bạn không có quyền quản trị.';
        end if;
        return query
          select users.id, coalesce(users.email, '')::text
          from auth.users as users
          where users.id = any(user_ids);
      end;
      $function$
    $sql$,
    target_schema
  );

  execute format('alter table %I.profiles enable row level security', target_schema);
  execute format('alter table %I.admins enable row level security', target_schema);
  execute format('alter table %I.feedback enable row level security', target_schema);
  execute format('alter table %I.feedback_comments enable row level security', target_schema);
  execute format('alter table %I.feedback_events enable row level security', target_schema);
  execute format(
    'alter table %I.feedback_comment_events enable row level security',
    target_schema
  );

  for policy in
    select table_name, policy_name
    from (values
      ('profiles', 'Public profiles are readable'),
      ('profiles', 'Users update own profile'),
      ('admins', 'Admins read own membership'),
      ('feedback', 'Public approved feedback is readable'),
      ('feedback', 'Users read own feedback'),
      ('feedback', 'Admins read all feedback'),
      ('feedback', 'Authenticated users create pending feedback'),
      ('feedback', 'Admins moderate feedback'),
      ('feedback_comments', 'Approved comments are readable'),
      ('feedback_comments', 'Users read own comments'),
      ('feedback_comments', 'Admins read all comments'),
      ('feedback_comments', 'Authenticated users comment on public feedback'),
      ('feedback_comments', 'Admins moderate comments'),
      ('feedback_events', 'Admins read moderation events'),
      ('feedback_comment_events', 'Admins read comment moderation events')
    ) as policies(table_name, policy_name)
  loop
    execute format(
      'drop policy if exists %I on %I.%I',
      policy.policy_name,
      target_schema,
      policy.table_name
    );
  end loop;

  execute format(
    $sql$
      create policy "Public profiles are readable"
      on %1$I.profiles for select
      to anon, authenticated
      using (true)
    $sql$,
    target_schema
  );
  execute format(
    $sql$
      create policy "Users update own profile"
      on %1$I.profiles for update
      to authenticated
      using (id = auth.uid())
      with check (id = auth.uid())
    $sql$,
    target_schema
  );
  execute format(
    $sql$
      create policy "Admins read own membership"
      on %1$I.admins for select
      to authenticated
      using (user_id = auth.uid() or %1$I.is_feedback_admin())
    $sql$,
    target_schema
  );
  execute format(
    $sql$
      create policy "Public approved feedback is readable"
      on %1$I.feedback for select
      to anon, authenticated
      using (
        deleted_at is null
        and visibility = 'public'
        and status in ('approved', 'resolved')
      )
    $sql$,
    target_schema
  );
  execute format(
    $sql$
      create policy "Users read own feedback"
      on %1$I.feedback for select
      to authenticated
      using (author_id = auth.uid() and deleted_at is null)
    $sql$,
    target_schema
  );
  execute format(
    $sql$
      create policy "Admins read all feedback"
      on %1$I.feedback for select
      to authenticated
      using (%1$I.is_feedback_admin())
    $sql$,
    target_schema
  );
  execute format(
    $sql$
      create policy "Authenticated users create pending feedback"
      on %1$I.feedback for insert
      to authenticated
      with check (author_id = auth.uid() and status = 'pending')
    $sql$,
    target_schema
  );
  execute format(
    $sql$
      create policy "Admins moderate feedback"
      on %1$I.feedback for update
      to authenticated
      using (%1$I.is_feedback_admin())
      with check (%1$I.is_feedback_admin())
    $sql$,
    target_schema
  );
  execute format(
    $sql$
      create policy "Approved comments are readable"
      on %1$I.feedback_comments for select
      to anon, authenticated
      using (
        deleted_at is null
        and status = 'approved'
        and exists (
          select 1 from %1$I.feedback f
          where f.id = feedback_id
            and f.deleted_at is null
            and f.visibility = 'public'
            and f.status in ('approved', 'resolved')
        )
      )
    $sql$,
    target_schema
  );
  execute format(
    $sql$
      create policy "Users read own comments"
      on %1$I.feedback_comments for select
      to authenticated
      using (author_id = auth.uid() and deleted_at is null)
    $sql$,
    target_schema
  );
  execute format(
    $sql$
      create policy "Admins read all comments"
      on %1$I.feedback_comments for select
      to authenticated
      using (%1$I.is_feedback_admin())
    $sql$,
    target_schema
  );
  execute format(
    $sql$
      create policy "Authenticated users comment on public feedback"
      on %1$I.feedback_comments for insert
      to authenticated
      with check (
        author_id = auth.uid()
        and status = 'pending'
        and exists (
          select 1 from %1$I.feedback f
          where f.id = feedback_id
            and f.deleted_at is null
            and f.visibility = 'public'
            and f.status in ('approved', 'resolved')
        )
      )
    $sql$,
    target_schema
  );
  execute format(
    $sql$
      create policy "Admins moderate comments"
      on %1$I.feedback_comments for update
      to authenticated
      using (%1$I.is_feedback_admin())
      with check (%1$I.is_feedback_admin())
    $sql$,
    target_schema
  );
  execute format(
    $sql$
      create policy "Admins read moderation events"
      on %1$I.feedback_events for select
      to authenticated
      using (%1$I.is_feedback_admin())
    $sql$,
    target_schema
  );
  execute format(
    $sql$
      create policy "Admins read comment moderation events"
      on %1$I.feedback_comment_events for select
      to authenticated
      using (%1$I.is_feedback_admin())
    $sql$,
    target_schema
  );

  execute format(
    'revoke all on function %1$I.delete_my_data() from public, anon',
    target_schema
  );
  execute format(
    'revoke all on function %1$I.delete_my_feedback(uuid) from public, anon',
    target_schema
  );
  execute format(
    'revoke all on function %1$I.delete_my_feedback_comment(uuid) from public, anon',
    target_schema
  );
  execute format(
    'revoke all on function %1$I.admin_user_emails(uuid[]) from public, anon',
    target_schema
  );
  execute format(
    'grant execute on function %1$I.delete_my_data() to authenticated',
    target_schema
  );
  execute format(
    'grant execute on function %1$I.delete_my_feedback(uuid) to authenticated',
    target_schema
  );
  execute format(
    'grant execute on function %1$I.delete_my_feedback_comment(uuid) to authenticated',
    target_schema
  );
  execute format(
    'grant execute on function %1$I.admin_user_emails(uuid[]) to authenticated',
    target_schema
  );

  execute format('grant select, update on %I.profiles to authenticated', target_schema);
  execute format('grant select on %I.profiles to anon', target_schema);
  execute format(
    'grant select, insert on %I.feedback to anon, authenticated',
    target_schema
  );
  execute format('grant update on %I.feedback to authenticated', target_schema);
  execute format(
    'grant select, insert on %I.feedback_comments to anon, authenticated',
    target_schema
  );
  execute format('grant update on %I.feedback_comments to authenticated', target_schema);
  execute format('grant select on %I.admins to authenticated', target_schema);
  execute format('grant select on %I.feedback_events to authenticated', target_schema);
  execute format(
    'grant select on %I.feedback_comment_events to authenticated',
    target_schema
  );
end;
$$;

revoke all on function public.install_vivu_environment(text) from public, anon, authenticated;
select public.install_vivu_environment('vivu_dev');
select public.install_vivu_environment('vivu_prod');

insert into vivu_dev.profiles
select * from public.profiles
on conflict (id) do nothing;

insert into vivu_dev.admins
select * from public.admins
on conflict (user_id) do nothing;

insert into vivu_dev.feedback
select * from public.feedback
on conflict (id) do nothing;

insert into vivu_dev.feedback_comments
select * from public.feedback_comments
on conflict (id) do nothing;

insert into vivu_dev.feedback_events
select * from public.feedback_events
on conflict (id) do nothing;

insert into vivu_dev.feedback_comment_events
select * from public.feedback_comment_events
on conflict (id) do nothing;

select setval(
  pg_get_serial_sequence('vivu_dev.feedback_events', 'id'),
  coalesce((select max(id) from vivu_dev.feedback_events), 1),
  exists (select 1 from vivu_dev.feedback_events)
);
select setval(
  pg_get_serial_sequence('vivu_dev.feedback_comment_events', 'id'),
  coalesce((select max(id) from vivu_dev.feedback_comment_events), 1),
  exists (select 1 from vivu_dev.feedback_comment_events)
);

create or replace function public.handle_new_profile()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  target_schema text;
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

  foreach target_schema in array array['vivu_dev', 'vivu_prod']
  loop
    execute format(
      $sql$
        insert into %I.profiles (id, display_name, avatar_url)
        values ($1, $2, $3)
        on conflict (id) do update
          set display_name = excluded.display_name,
              avatar_url = excluded.avatar_url
      $sql$,
      target_schema
    ) using
      new.id,
      coalesce(
        nullif(new.raw_user_meta_data ->> 'full_name', ''),
        nullif(new.raw_user_meta_data ->> 'name', ''),
        'Người dùng Vi Vu'
      ),
      nullif(new.raw_user_meta_data ->> 'avatar_url', '');
  end loop;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert or update on auth.users
for each row execute function public.handle_new_profile();

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'vivu_dev'
      and tablename = 'feedback'
  ) then
    alter publication supabase_realtime add table vivu_dev.feedback;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'vivu_dev'
      and tablename = 'feedback_comments'
  ) then
    alter publication supabase_realtime add table vivu_dev.feedback_comments;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'vivu_prod'
      and tablename = 'feedback'
  ) then
    alter publication supabase_realtime add table vivu_prod.feedback;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'vivu_prod'
      and tablename = 'feedback_comments'
  ) then
    alter publication supabase_realtime add table vivu_prod.feedback_comments;
  end if;
end;
$$;

grant select, update on public.profiles to authenticated;
drop function public.install_vivu_environment(text);
