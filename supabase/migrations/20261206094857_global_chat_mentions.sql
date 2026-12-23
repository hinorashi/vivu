alter table vivu.global_chat_messages
  add column mentions jsonb not null default '[]'::jsonb,
  add constraint global_chat_mentions_is_array
    check (jsonb_typeof(mentions) = 'array');

create function private.global_chat_members(caller_session_id uuid)
returns table (user_id uuid, display_name text)
language plpgsql stable security definer set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  auth_session text := (select auth.jwt() ->> 'session_id');
begin
  if caller is null or auth_session is null or not exists (
    select 1 from auth.users u
    where u.id = caller and not coalesce(u.is_anonymous, false)
  ) then
    raise exception 'Hãy đăng nhập để xem thành viên đang chuyện trò.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from vivu.global_chat_sessions s
    where s.id = caller_session_id
      and s.user_id = caller
      and s.auth_session_id = auth_session
      and s.left_at is null
      and s.expires_at > now()
  ) then
    raise exception 'Phiên chat đã hết hạn. Hãy kết nối lại.' using errcode = '42501';
  end if;

  return query
    select distinct on (s.user_id)
      s.user_id,
      coalesce(nullif(p.display_name, ''), 'Thành viên Vi Vu')
    from vivu.global_chat_sessions s
    left join vivu.profiles p on p.id = s.user_id
    where s.user_id <> caller
      and s.left_at is null
      and s.expires_at > now()
      and lower(coalesce(p.display_name, '')) <> 'sen'
    order by s.user_id, s.joined_at;
end;
$$;
revoke all on function private.global_chat_members(uuid) from public, anon, authenticated;
grant execute on function private.global_chat_members(uuid) to authenticated;

create function vivu.global_chat_members(session_id uuid)
returns table (user_id uuid, display_name text)
language sql stable security invoker set search_path = ''
as $$ select * from private.global_chat_members(session_id); $$;
revoke all on function vivu.global_chat_members(uuid) from public, anon, authenticated;
grant execute on function vivu.global_chat_members(uuid) to authenticated;

create function private.global_chat_send(
  session_id uuid,
  message_body text,
  message_id uuid,
  message_mentions jsonb
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  auth_session text := (select auth.jwt() ->> 'session_id');
  membership vivu.global_chat_sessions%rowtype;
  sent_id bigint;
  mention record;
  expected_label text;
  canonical_mentions jsonb := '[]'::jsonb;
  last_mention_end integer := -1;
begin
  if caller is null or auth_session is null or not exists (
    select 1 from auth.users u
    where u.id = caller and not coalesce(u.is_anonymous, false)
  ) then
    raise exception 'Hãy đăng nhập bằng tài khoản để trò chuyện.' using errcode = '42501';
  end if;
  select * into membership from vivu.global_chat_sessions
  where id = session_id
    and user_id = caller
    and auth_session_id = auth_session
    and left_at is null
    and expires_at > now();
  if membership.id is null then
    raise exception 'Phiên chat đã hết hạn. Hãy kết nối lại.' using errcode = '42501';
  end if;

  message_body := btrim(message_body, E' \t\n\r');
  if message_body is null or char_length(message_body) not between 1 and 1000 or message_id is null then
    raise exception 'Tin nhắn cần từ 1 đến 1000 ký tự.' using errcode = '22023';
  end if;
  if message_mentions is null or jsonb_typeof(message_mentions) <> 'array' then
    raise exception 'Danh sách mention không hợp lệ.' using errcode = '22023';
  end if;
  if jsonb_array_length(message_mentions) > 20 then
    raise exception 'Một tin nhắn chỉ được mention tối đa 20 lần.' using errcode = '22023';
  end if;

  for mention in
    select
      value ->> 'user_id' as user_id_text,
      (value ->> 'start')::integer as mention_start,
      (value ->> 'length')::integer as mention_length
    from jsonb_array_elements(message_mentions)
    order by (value ->> 'start')::integer
  loop
    if mention.mention_start is null or mention.mention_start < 0
      or mention.mention_length is null or mention.mention_length < 2
      or mention.mention_start + mention.mention_length > char_length(message_body) then
      raise exception 'Vị trí mention không hợp lệ.' using errcode = '22023';
    end if;
    if mention.mention_start < last_mention_end then
      raise exception 'Các mention không được chồng vị trí.' using errcode = '22023';
    end if;
    last_mention_end := mention.mention_start + mention.mention_length;

    if mention.user_id_text is null then
      expected_label := '@Sen';
    else
      select '@' || coalesce(nullif(p.display_name, ''), 'Thành viên Vi Vu')
      into expected_label
      from vivu.global_chat_sessions s
      left join vivu.profiles p on p.id = s.user_id
      where s.user_id = mention.user_id_text::uuid
        and s.left_at is null
        and s.expires_at > now()
      limit 1;
      if expected_label is null or expected_label = '@Sen' then
        raise exception 'Chỉ được mention thành viên đang trong phòng chat và Sen.' using errcode = '22023';
      end if;
    end if;

    if substring(message_body from mention.mention_start + 1 for mention.mention_length)
      is distinct from expected_label
      or mention.mention_length <> char_length(expected_label) then
      raise exception 'Nhãn mention không khớp nội dung tin nhắn.' using errcode = '22023';
    end if;

    canonical_mentions := canonical_mentions || jsonb_build_array(jsonb_build_object(
      'user_id', mention.user_id_text,
      'start', mention.mention_start,
      'length', mention.mention_length
    ));
  end loop;

  if exists (
    select 1 from vivu.global_chat_messages
    where client_id = message_id and user_id <> caller
  ) then
    raise exception 'Mã tin nhắn không hợp lệ.' using errcode = '42501';
  end if;
  insert into vivu.global_chat_messages (user_id, kind, body, client_id, mentions)
  values (caller, 'message', message_body, message_id, canonical_mentions)
  on conflict (client_id) do nothing;
  select id into sent_id from vivu.global_chat_messages where client_id = message_id;
  update vivu.global_chat_sessions set expires_at = now() + interval '120 seconds'
  where id = membership.id;
  return jsonb_build_object('message_id', sent_id);
end;
$$;
revoke all on function private.global_chat_send(uuid, text, uuid, jsonb) from public, anon, authenticated;
grant execute on function private.global_chat_send(uuid, text, uuid, jsonb) to authenticated;

create function vivu.global_chat_send(
  session_id uuid,
  message_body text,
  message_id uuid,
  message_mentions jsonb default '[]'::jsonb
)
returns jsonb
language sql security invoker set search_path = ''
as $$ select private.global_chat_send(session_id, message_body, message_id, message_mentions); $$;
revoke all on function vivu.global_chat_send(uuid, text, uuid, jsonb) from public, anon, authenticated;
grant execute on function vivu.global_chat_send(uuid, text, uuid, jsonb) to authenticated;

drop function vivu.global_chat_history(bigint, bigint);
drop function private.global_chat_history(bigint, bigint);

create function private.global_chat_history(after_id bigint, before_id bigint)
returns table (
  id bigint, user_id uuid, kind text, body text, created_at timestamptz,
  display_name text, reply_to bigint, sources jsonb, mentions jsonb
)
language sql stable security definer set search_path = ''
as $$
  select m.id, m.user_id, m.kind, m.body, m.created_at,
    case when m.kind = 'bot' then 'Sen'
      else coalesce(nullif(p.display_name, ''), 'Thành viên Vi Vu') end,
    m.reply_to, m.sources, m.mentions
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
grant execute on function private.global_chat_history(bigint, bigint) to anon, authenticated;

create function vivu.global_chat_history(after_id bigint default null, before_id bigint default null)
returns table (
  id bigint, user_id uuid, kind text, body text, created_at timestamptz,
  display_name text, reply_to bigint, sources jsonb, mentions jsonb
)
language sql stable security invoker set search_path = ''
as $$ select * from private.global_chat_history(after_id, before_id); $$;
revoke all on function vivu.global_chat_history(bigint, bigint) from public, anon, authenticated;
grant execute on function vivu.global_chat_history(bigint, bigint) to anon, authenticated;