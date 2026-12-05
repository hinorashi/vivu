grant usage on schema private to anon;

create or replace function private.global_chat_read_since()
returns timestamptz
language plpgsql stable security definer set search_path = ''
as $$
declare
  history integer;
  caller uuid := (select auth.uid());
begin
  select history_minutes into history from vivu.global_chat_settings where id = 1;
  if caller is null or exists (
    select 1 from auth.users u
    where u.id = caller and coalesce(u.is_anonymous, false)
  ) then
    return now() - make_interval(mins => history);
  end if;

  return (
    select min(s.read_since)
    from vivu.global_chat_sessions s
    where s.user_id = caller
      and s.auth_session_id = (select auth.jwt() ->> 'session_id')
      and s.left_at is null
      and s.expires_at > now()
  );
end;
$$;

revoke all on function private.global_chat_read_since() from public, anon, authenticated;
grant execute on function private.global_chat_read_since() to anon, authenticated;

grant select on vivu.global_chat_messages to anon;
create policy "Guests preview recent chat"
  on vivu.global_chat_messages for select to anon
  using (created_at >= (select private.global_chat_read_since()));

grant execute on function private.global_chat_history(bigint, bigint) to anon;
grant execute on function vivu.global_chat_history(bigint, bigint) to anon, authenticated;

create function private.global_chat_policy()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('history_minutes', history_minutes)
  from vivu.global_chat_settings
  where id = 1;
$$;
revoke all on function private.global_chat_policy() from public, anon, authenticated;
grant execute on function private.global_chat_policy() to anon, authenticated;

create function vivu.global_chat_policy()
returns jsonb
language sql stable security invoker set search_path = ''
as $$ select private.global_chat_policy(); $$;
revoke all on function vivu.global_chat_policy() from public, anon, authenticated;
grant execute on function vivu.global_chat_policy() to anon, authenticated;

create function private.global_chat_delete(session_id uuid, target_message_id bigint)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  auth_session text := (select auth.jwt() ->> 'session_id');
  message_user uuid;
  message_kind text;
begin
  if caller is null or auth_session is null or not exists (
    select 1 from auth.users u where u.id = caller and not coalesce(u.is_anonymous, false)
  ) then
    raise exception 'Hãy đăng nhập bằng tài khoản để quản lý tin nhắn.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from vivu.global_chat_sessions s
    where s.id = session_id
      and s.user_id = caller
      and s.auth_session_id = auth_session
      and s.left_at is null
      and s.expires_at > now()
  ) then
    raise exception 'Phiên chat đã hết hạn. Hãy kết nối lại.' using errcode = '42501';
  end if;

  select m.user_id, m.kind into message_user, message_kind
  from vivu.global_chat_messages m
  where m.id = target_message_id
  for update;
  if not found or message_kind <> 'message' then
    raise exception 'Tin nhắn không tồn tại hoặc đã được xóa.' using errcode = '22023';
  end if;
  if message_user <> caller and not exists (
    select 1 from vivu.admins a where a.user_id = caller
  ) then
    raise exception 'Bạn chỉ được xóa tin nhắn của mình.' using errcode = '42501';
  end if;

  delete from vivu.global_chat_messages where id = target_message_id;
  update vivu.global_chat_sessions set expires_at = now() + interval '120 seconds'
  where id = session_id;
  return jsonb_build_object('deleted_message_id', target_message_id);
end;
$$;
revoke all on function private.global_chat_delete(uuid, bigint) from public, anon, authenticated;
grant execute on function private.global_chat_delete(uuid, bigint) to authenticated;

create function vivu.global_chat_delete(session_id uuid, target_message_id bigint)
returns jsonb
language sql security invoker set search_path = ''
as $$ select private.global_chat_delete(session_id, target_message_id); $$;
revoke all on function vivu.global_chat_delete(uuid, bigint) from public, anon, authenticated;
grant execute on function vivu.global_chat_delete(uuid, bigint) to authenticated;