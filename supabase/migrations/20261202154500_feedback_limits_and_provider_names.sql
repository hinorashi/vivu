create or replace function public.provider_display_name(
  provider_metadata jsonb,
  provider_email text default null
)
returns text
language sql
immutable
set search_path = public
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

do $$
declare
  target_schema text;
  constraint_name text;
begin
  foreach target_schema in array array['public', 'vivu_dev', 'vivu_prod']
  loop
    execute format(
      $sql$
        update %1$I.profiles profile
        set display_name = public.provider_display_name(users.raw_user_meta_data, users.email)
        from auth.users users
        where profile.id = users.id
      $sql$,
      target_schema
    );

    execute format(
      $sql$
        update %1$I.feedback item
        set author_name = profile.display_name
        from %1$I.profiles profile
        where item.author_id = profile.id
          and item.is_anonymous = false
      $sql$,
      target_schema
    );
    execute format(
      $sql$
        update %1$I.feedback_comments item
        set author_name = profile.display_name
        from %1$I.profiles profile
        where item.author_id = profile.id
          and item.is_anonymous = false
      $sql$,
      target_schema
    );

    for constraint_name in
      select conname
      from pg_constraint
      where conrelid = to_regclass(format('%I.feedback', target_schema))
        and contype = 'c'
        and (
          pg_get_constraintdef(oid) ilike '%char_length(title)%'
          or pg_get_constraintdef(oid) ilike '%char_length(body)%'
        )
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
        add constraint feedback_title_length_check
        check (char_length(title) between 3 and 120)
      $sql$,
      target_schema
    );
    execute format(
      $sql$
        alter table %1$I.feedback
        add constraint feedback_body_length_check
        check (char_length(body) between 10 and 3000)
      $sql$,
      target_schema
    );
  end loop;
end;
$$;
