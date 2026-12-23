create or replace function private.global_chat_send(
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