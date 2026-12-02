create or replace function public.set_feedback_author_email()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $function$
begin
  if new.is_anonymous then
    new.author_name := null;
    new.author_email := null;
    return new;
  end if;

  select
    coalesce(profile.display_name, 'Người dùng Vi Vu'),
    users.email
  into new.author_name, new.author_email
  from auth.users users
  left join public.profiles profile on profile.id = users.id
  where users.id = new.author_id;

  return new;
end;
$function$;

revoke all on function public.set_feedback_author_email() from public, anon;

do $$
declare
  target_schema text;
begin
  foreach target_schema in array array['public', 'vivu_dev', 'vivu_prod']
  loop
    execute format(
      'alter table %1$I.feedback add column if not exists author_email text',
      target_schema
    );
    execute format(
      'alter table %1$I.feedback_comments add column if not exists author_email text',
      target_schema
    );
    execute format(
      'alter table %1$I.feedback add column if not exists author_name text',
      target_schema
    );
    execute format(
      'alter table %1$I.feedback_comments add column if not exists author_name text',
      target_schema
    );

    execute format(
      $sql$
        update %1$I.feedback item
        set author_name = coalesce(profile.display_name, 'Người dùng Vi Vu'),
            author_email = users.email
        from auth.users users
        left join public.profiles profile on profile.id = users.id
        where item.author_id = users.id
          and item.is_anonymous = false
      $sql$,
      target_schema
    );
    execute format(
      $sql$
        update %1$I.feedback_comments item
        set author_name = coalesce(profile.display_name, 'Người dùng Vi Vu'),
            author_email = users.email
        from auth.users users
        left join public.profiles profile on profile.id = users.id
        where item.author_id = users.id
          and item.is_anonymous = false
      $sql$,
      target_schema
    );
    execute format(
      'update %1$I.feedback set author_name = null, author_email = null where is_anonymous = true',
      target_schema
    );
    execute format(
      'update %1$I.feedback_comments set author_name = null, author_email = null where is_anonymous = true',
      target_schema
    );

    execute format(
      'drop trigger if exists feedback_set_author_email on %1$I.feedback',
      target_schema
    );
    execute format(
      $sql$
        create trigger feedback_set_author_email
        before insert or update of author_id, is_anonymous
        on %1$I.feedback
        for each row execute function public.set_feedback_author_email()
      $sql$,
      target_schema
    );
    execute format(
      'drop trigger if exists feedback_comment_set_author_email on %1$I.feedback_comments',
      target_schema
    );
    execute format(
      $sql$
        create trigger feedback_comment_set_author_email
        before insert or update of author_id, is_anonymous
        on %1$I.feedback_comments
        for each row execute function public.set_feedback_author_email()
      $sql$,
      target_schema
    );
  end loop;
end;
$$;
