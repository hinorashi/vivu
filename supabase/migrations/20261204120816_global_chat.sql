create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table vivu.global_chat_settings (
  id integer primary key check (id = 1),
  history_minutes integer not null default 30 check (history_minutes between 0 and 1440)
);
insert into vivu.global_chat_settings (id) values (1);

create table vivu.global_chat_sessions (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  auth_session_id text not null,
  joined_at timestamptz not null default now(),
  read_since timestamptz not null,
  expires_at timestamptz not null,
  left_at timestamptz
);
create index global_chat_sessions_user_idx
  on vivu.global_chat_sessions (user_id, auth_session_id) where left_at is null;
create index global_chat_sessions_expiry_idx
  on vivu.global_chat_sessions (expires_at) where left_at is null;

create table vivu.global_chat_messages (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('message', 'join', 'leave')),
  body text,
  client_id uuid unique,
  created_at timestamptz not null default now(),
  constraint global_chat_body check (
    (kind = 'message' and body is not null and body = btrim(body) and char_length(body) between 1 and 1000)
    or (kind in ('join', 'leave') and body is null)
  )
);
create index global_chat_messages_created_idx on vivu.global_chat_messages (created_at, id);
create index global_chat_messages_user_idx on vivu.global_chat_messages (user_id);

alter table vivu.global_chat_settings enable row level security;
alter table vivu.global_chat_sessions enable row level security;
alter table vivu.global_chat_messages enable row level security;
revoke all on vivu.global_chat_settings, vivu.global_chat_sessions,
  vivu.global_chat_messages from public, anon, authenticated;

create function private.global_chat_read_since()
returns timestamptz
language sql stable security definer set search_path = ''
as $$
  select min(s.read_since)
  from vivu.global_chat_sessions s
  where s.user_id = (select auth.uid())
    and s.auth_session_id = (select auth.jwt() ->> 'session_id')
    and s.left_at is null and s.expires_at > now()
    and exists (
      select 1 from auth.users u
      where u.id = (select auth.uid()) and not coalesce(u.is_anonymous, false)
    );
$$;
revoke all on function private.global_chat_read_since() from public, anon, authenticated;
grant execute on function private.global_chat_read_since() to authenticated;

grant select on vivu.global_chat_messages to authenticated;
create policy "Members read chat since their arrival window"
  on vivu.global_chat_messages for select to authenticated
  using (created_at >= (select private.global_chat_read_since()));

-- Only this authenticated server entry point can create membership and system events.
create function private.global_chat_action(
  action text, session_id uuid, message_body text, message_id uuid
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  auth_session text := (select auth.jwt() ->> 'session_id');
  membership vivu.global_chat_sessions%rowtype;
  history integer;
  expired_user uuid;
  sent_id bigint;
begin
  if caller is null or auth_session is null or not exists (
    select 1 from auth.users u where u.id = caller and not coalesce(u.is_anonymous, false)
  ) then
    raise exception 'Hãy đăng nhập bằng tài khoản để trò chuyện.' using errcode = '42501';
  end if;
  if session_id is null or action not in ('join', 'heartbeat', 'leave', 'send') or action is null then
    raise exception 'Thao tác chat không hợp lệ.' using errcode = '22023';
  end if;

  -- Serialize membership changes so multiple tabs emit one user-level join/leave.
  perform pg_advisory_xact_lock(834217, 1);
  for expired_user in
    update vivu.global_chat_sessions set left_at = expires_at
    where left_at is null and expires_at <= now()
    returning user_id
  loop
    if not exists (
      select 1 from vivu.global_chat_sessions where user_id = expired_user and left_at is null
    ) and not exists (
      select 1 from vivu.global_chat_messages
      where user_id = expired_user and kind = 'leave' and created_at = now()
    ) then
      insert into vivu.global_chat_messages (user_id, kind) values (expired_user, 'leave');
    end if;
  end loop;

  select * into membership from vivu.global_chat_sessions where id = session_id;
  if found and (membership.user_id <> caller or membership.auth_session_id <> auth_session) then
    raise exception 'Phiên chat không thuộc tài khoản này.' using errcode = '42501';
  end if;
  select history_minutes into history from vivu.global_chat_settings where id = 1;

  if action = 'join' then
    if membership.id is not null and membership.left_at is not null then
      raise exception 'Phiên chat đã kết thúc. Hãy tham gia lại.' using errcode = '22023';
    end if;
    if membership.id is null then
      if not exists (
        select 1 from vivu.global_chat_sessions where user_id = caller and left_at is null
      ) then
        insert into vivu.global_chat_messages (user_id, kind) values (caller, 'join');
      end if;
      insert into vivu.global_chat_sessions (id, user_id, auth_session_id, read_since, expires_at)
      values (session_id, caller, auth_session, now() - make_interval(mins => history), now() + interval '120 seconds')
      returning * into membership;
    end if;
    return jsonb_build_object('history_minutes', history, 'read_since', membership.read_since);
  end if;

  if action = 'leave' and (membership.id is null or membership.left_at is not null) then
    return '{}'::jsonb;
  end if;
  if membership.id is null or membership.left_at is not null then
    raise exception 'Phiên chat đã hết hạn. Hãy kết nối lại.' using errcode = '42501';
  end if;

  if action = 'leave' then
    update vivu.global_chat_sessions set left_at = now() where id = session_id;
    if not exists (
      select 1 from vivu.global_chat_sessions where user_id = caller and left_at is null
    ) then
      insert into vivu.global_chat_messages (user_id, kind) values (caller, 'leave');
    end if;
  else
    update vivu.global_chat_sessions set expires_at = now() + interval '120 seconds' where id = session_id;
    if action = 'send' then
      message_body := btrim(message_body, E' \t\n\r');
      if message_body is null or char_length(message_body) not between 1 and 1000 or message_id is null then
        raise exception 'Tin nhắn cần từ 1 đến 1000 ký tự.' using errcode = '22023';
      end if;
      if exists (
        select 1 from vivu.global_chat_messages
        where client_id = message_id and user_id <> caller
      ) then
        raise exception 'Mã tin nhắn không hợp lệ.' using errcode = '42501';
      end if;
      insert into vivu.global_chat_messages (user_id, kind, body, client_id)
      values (caller, 'message', message_body, message_id)
      on conflict (client_id) do nothing;
      select id into sent_id from vivu.global_chat_messages where client_id = message_id;
    end if;
  end if;
  return jsonb_build_object('message_id', sent_id);
end;
$$;
revoke all on function private.global_chat_action(text, uuid, text, uuid) from public, anon, authenticated;
grant execute on function private.global_chat_action(text, uuid, text, uuid) to authenticated;

create function vivu.global_chat_action(
  action text, session_id uuid, message_body text default null, message_id uuid default null
)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.global_chat_action(action, session_id, message_body, message_id); $$;
revoke all on function vivu.global_chat_action(text, uuid, text, uuid) from public, anon, authenticated;
grant execute on function vivu.global_chat_action(text, uuid, text, uuid) to authenticated;

create function private.global_chat_history(after_id bigint, before_id bigint)
returns table (id bigint, user_id uuid, kind text, body text, created_at timestamptz, display_name text)
language sql stable security definer set search_path = ''
as $$
  select m.id, m.user_id, m.kind, m.body, m.created_at,
    coalesce(nullif(p.display_name, ''), 'Thành viên Vi Vu')
  from vivu.global_chat_messages m
  left join vivu.profiles p on p.id = m.user_id
  where m.created_at >= (select private.global_chat_read_since())
    and (after_id is null or m.id > after_id)
    and (before_id is null or m.id < before_id)
  order by
    case when after_id is not null then m.id end asc,
    case when after_id is null then m.id end desc
  limit 100;
$$;
revoke all on function private.global_chat_history(bigint, bigint) from public, anon, authenticated;
grant execute on function private.global_chat_history(bigint, bigint) to authenticated;

create function vivu.global_chat_history(after_id bigint default null, before_id bigint default null)
returns table (id bigint, user_id uuid, kind text, body text, created_at timestamptz, display_name text)
language sql stable security invoker set search_path = ''
as $$ select * from private.global_chat_history(after_id, before_id); $$;
revoke all on function vivu.global_chat_history(bigint, bigint) from public, anon, authenticated;
grant execute on function vivu.global_chat_history(bigint, bigint) to authenticated;

alter publication supabase_realtime add table vivu.global_chat_messages;