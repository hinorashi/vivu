begin;

insert into auth.users (id, email, raw_user_meta_data)
values
  ('fc000000-0000-4000-8000-000000000001', 'chat-test-1@vivu.invalid', '{"full_name":"Kiểm thử chat A"}'),
  ('fc000000-0000-4000-8000-000000000002', 'chat-test-2@vivu.invalid', '{"full_name":"Kiểm thử chat B"}');
insert into auth.users (id, is_anonymous, raw_user_meta_data)
values ('fc000000-0000-4000-8000-000000000003', true, '{}');
update vivu.global_chat_settings set history_minutes = 30 where id = 1;
insert into vivu.global_chat_messages (user_id, kind, body, created_at)
values
  ('fc000000-0000-4000-8000-000000000002', 'message', 'Tin quá cũ', now() - interval '30 minutes 1 second'),
  ('fc000000-0000-4000-8000-000000000002', 'message', 'Tin trong cửa sổ', now() - interval '30 minutes');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"fc000000-0000-4000-8000-000000000001","role":"authenticated","session_id":"chat-test-auth-a"}', true);
do $$
begin
  if exists (select 1 from vivu.global_chat_history()) then
    raise exception 'User chưa tham gia không được đọc lịch sử.';
  end if;
end;
$$;
select vivu.global_chat_action('join', 'fc000000-0000-4000-8000-000000000011');
select vivu.global_chat_action('join', 'fc000000-0000-4000-8000-000000000012');
select set_config('request.jwt.claims', '{"sub":"fc000000-0000-4000-8000-000000000001","role":"authenticated","session_id":"chat-test-auth-other"}', true);
do $$
begin
  if exists (select 1 from vivu.global_chat_history()) then
    raise exception 'Phiên Auth khác không được dùng membership cũ.';
  end if;
  begin
    perform vivu.global_chat_action('heartbeat', 'fc000000-0000-4000-8000-000000000012');
    raise exception 'Không được dùng membership của phiên Auth khác.';
  exception when insufficient_privilege then null;
  end;
end;
$$;
select set_config('request.jwt.claims', '{"sub":"fc000000-0000-4000-8000-000000000001","role":"authenticated","session_id":"chat-test-auth-a"}', true);
do $$
declare
  first_id bigint;
  next_id bigint;
begin
  if exists (select 1 from vivu.global_chat_history() where body = 'Tin quá cũ') then
    raise exception 'RPC lộ tin cũ hơn cửa sổ.';
  end if;
  if exists (select 1 from vivu.global_chat_messages where body = 'Tin quá cũ') then
    raise exception 'RLS lộ tin cũ qua SELECT trực tiếp.';
  end if;
  if not exists (select 1 from vivu.global_chat_history() where body = 'Tin trong cửa sổ') then
    raise exception 'Không đọc được tin đúng ranh giới 30 phút.';
  end if;
  if (select count(*) from vivu.global_chat_history()
      where user_id = 'fc000000-0000-4000-8000-000000000001' and kind = 'join') <> 1 then
    raise exception 'Nhiều tab không được phát nhiều sự kiện tham gia.';
  end if;
  first_id := (vivu.global_chat_action('send', 'fc000000-0000-4000-8000-000000000011',
    'Chào cả nhà 🌸', 'fc000000-0000-4000-8000-000000000021')->>'message_id')::bigint;
  next_id := (vivu.global_chat_action('send', 'fc000000-0000-4000-8000-000000000011',
    'Chào cả nhà 🌸', 'fc000000-0000-4000-8000-000000000021')->>'message_id')::bigint;
  if first_id <> next_id then
    raise exception 'Gửi lại cùng mã phải là cùng tin nhắn.';
  end if;
  begin
    perform vivu.global_chat_delete(
      'fc000000-0000-4000-8000-000000000011',
      (select id from vivu.global_chat_messages where body = 'Tin trong cửa sổ')
    );
    raise exception 'Người dùng không được xóa tin của người khác.';
  exception when insufficient_privilege then null;
  end;
  perform vivu.global_chat_delete(
    'fc000000-0000-4000-8000-000000000011',
    first_id
  );
  if exists (select 1 from vivu.global_chat_messages where id = first_id) then
    raise exception 'Chủ tin phải xóa được tin của mình.';
  end if;
  begin
    perform vivu.global_chat_action('send', 'fc000000-0000-4000-8000-000000000011',
      E' \n ', gen_random_uuid());
    raise exception 'Không được gửi tin trắng.';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform vivu.global_chat_action('send', 'fc000000-0000-4000-8000-000000000011',
      repeat('🌸', 1001), gen_random_uuid());
    raise exception 'Không được gửi tin quá dài.';
  exception when invalid_parameter_value then null;
  end;
  begin
    insert into vivu.global_chat_messages (user_id, kind)
    values ('fc000000-0000-4000-8000-000000000001', 'join');
    raise exception 'Client không được giả sự kiện hệ thống.';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;
insert into vivu.global_chat_messages (user_id, kind, body)
select 'fc000000-0000-4000-8000-000000000002', 'message', 'Trang tin ' || n
from generate_series(1, 205) n;
set local role authenticated;
do $$
declare
  oldest bigint;
  previous_count integer;
begin
  select min(id) into oldest from vivu.global_chat_history();
  select count(*) into previous_count from vivu.global_chat_history(null, oldest);
  if previous_count <> 100 then
    raise exception 'Phân trang lùi không trả đủ trang trước.';
  end if;
  if (select count(*) from vivu.global_chat_history(oldest, null)) <> 99 then
    raise exception 'Con trỏ tin mới phải loại đúng tin đã đọc.';
  end if;
end;
$$;
select vivu.global_chat_action('leave', 'fc000000-0000-4000-8000-000000000011');
do $$
begin
  if exists (select 1 from vivu.global_chat_history()
    where user_id = 'fc000000-0000-4000-8000-000000000001' and kind = 'leave') then
    raise exception 'Đóng một tab chưa phải rời nếu tab khác còn tham gia.';
  end if;
end;
$$;

select set_config('request.jwt.claims', '{"sub":"fc000000-0000-4000-8000-000000000002","role":"authenticated","session_id":"chat-test-auth-b"}', true);
do $$
begin
  begin
    perform vivu.global_chat_action('heartbeat', 'fc000000-0000-4000-8000-000000000012');
    raise exception 'Không được dùng phiên người khác.';
  exception when insufficient_privilege then null;
  end;
end;
$$;
select vivu.global_chat_action('join', 'fc000000-0000-4000-8000-000000000013');
select vivu.global_chat_action('send', 'fc000000-0000-4000-8000-000000000013',
  'Tin quản trị sẽ xóa', 'fc000000-0000-4000-8000-000000000022');
do $$
declare
  mentioned_name text;
  mentioned_body text;
  mention_payload jsonb;
  mentioned_id bigint;
  sen_id bigint;
begin
  if not exists (
    select 1 from vivu.global_chat_members('fc000000-0000-4000-8000-000000000013')
    where user_id = 'fc000000-0000-4000-8000-000000000001'
  ) then
    raise exception 'Danh sách mention phải chỉ gồm thành viên đang online.';
  end if;
  select display_name into mentioned_name
  from vivu.global_chat_members('fc000000-0000-4000-8000-000000000013')
  where user_id = 'fc000000-0000-4000-8000-000000000001';
  mentioned_body := '@' || mentioned_name || ' chào bạn';
  mention_payload := jsonb_build_array(jsonb_build_object(
    'user_id', 'fc000000-0000-4000-8000-000000000001',
    'start', 0,
    'length', char_length('@' || mentioned_name)
  ));
  mentioned_id := (vivu.global_chat_send(
    'fc000000-0000-4000-8000-000000000013',
    mentioned_body,
    'fc000000-0000-4000-8000-000000000023',
    mention_payload
  )->>'message_id')::bigint;
  if not exists (
    select 1 from vivu.global_chat_history()
    where id = mentioned_id
      and mentions @> mention_payload
  ) then
    raise exception 'Lịch sử phải trả metadata mention đã xác thực.';
  end if;
  sen_id := (vivu.global_chat_send(
    'fc000000-0000-4000-8000-000000000013',
    '@Sen chào bạn',
    'fc000000-0000-4000-8000-000000000025',
    '[{"user_id":null,"start":0,"length":4}]'::jsonb
  )->>'message_id')::bigint;
  if not exists (
    select 1 from vivu.global_chat_history()
    where id = sen_id and mentions -> 0 ->> 'user_id' is null
  ) then
    raise exception 'Mention @Sen phải được lưu như gợi ý đặc biệt.';
  end if;
  begin
    perform vivu.global_chat_send(
      'fc000000-0000-4000-8000-000000000013',
      '@khách rời mạng',
      'fc000000-0000-4000-8000-000000000024',
      jsonb_build_array(jsonb_build_object(
        'user_id', 'fc000000-0000-4000-8000-000000000003',
        'start', 0,
        'length', char_length('@khách rời mạng')
      ))
    );
    raise exception 'Không được mention tài khoản không còn trong phòng.';
  exception when invalid_parameter_value then null;
  end;
end;
$$;
reset role;
insert into vivu.admins (user_id)
values ('fc000000-0000-4000-8000-000000000001');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"fc000000-0000-4000-8000-000000000001","role":"authenticated","session_id":"chat-test-auth-a"}', true);
select vivu.global_chat_delete(
  'fc000000-0000-4000-8000-000000000012',
  (select id from vivu.global_chat_messages where body = 'Tin quản trị sẽ xóa')
);
do $$
begin
  if exists (
    select 1 from vivu.global_chat_messages where body = 'Tin quản trị sẽ xóa'
  ) then
    raise exception 'Quản trị viên phải xóa được tin của người khác.';
  end if;
end;
$$;
select set_config('request.jwt.claims', '{"sub":"fc000000-0000-4000-8000-000000000002","role":"authenticated","session_id":"chat-test-auth-b"}', true);
reset role;
update vivu.global_chat_sessions set expires_at = now() - interval '1 second'
where id = 'fc000000-0000-4000-8000-000000000012';
set local role authenticated;
select vivu.global_chat_action('heartbeat', 'fc000000-0000-4000-8000-000000000013');
do $$
begin
  if (select count(*) from vivu.global_chat_history()
    where user_id = 'fc000000-0000-4000-8000-000000000001' and kind = 'leave') <> 1 then
    raise exception 'Phiên mất kết nối phải có đúng một sự kiện rời.';
  end if;
end;
$$;
select set_config('request.jwt.claims', '{"sub":"fc000000-0000-4000-8000-000000000001","role":"authenticated","session_id":"chat-test-auth-a"}', true);
do $$
begin
  if exists (select 1 from vivu.global_chat_history()) then
    raise exception 'Tài khoản đã rời không được tiếp tục đọc.';
  end if;
end;
$$;

reset role;
update vivu.global_chat_settings set history_minutes = 0 where id = 1;
set local role authenticated;
select vivu.global_chat_action('join', 'fc000000-0000-4000-8000-000000000014');
do $$
begin
  if exists (select 1 from vivu.global_chat_history() where body = 'Tin trong cửa sổ') then
    raise exception 'Cấu hình 0 phút không được lộ lịch sử.';
  end if;
end;
$$;
select set_config('request.jwt.claims', '{"sub":"fc000000-0000-4000-8000-000000000003","role":"authenticated","session_id":"chat-test-auth-anon"}', true);
do $$
begin
  begin
    perform vivu.global_chat_action('join', 'fc000000-0000-4000-8000-000000000015');
    raise exception 'Supabase anonymous sign-in không được tham gia chat.';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;
update vivu.global_chat_settings set history_minutes = 30 where id = 1;
insert into vivu.global_chat_messages (user_id, kind, body, created_at)
values
  ('fc000000-0000-4000-8000-000000000002', 'message', 'Tin mới cho khách', now()),
  ('fc000000-0000-4000-8000-000000000002', 'message', 'Tin cũ cho khách', now() - interval '30 minutes 1 second');
set local role anon;
do $$
begin
  if exists (
    select 1 from vivu.global_chat_history() where body = 'Tin cũ cho khách'
  ) or exists (
    select 1 from vivu.global_chat_messages where body = 'Tin cũ cho khách'
  ) then
    raise exception 'Khách chưa đăng nhập không được xem tin quá cửa sổ hiện tại.';
  end if;
  if not exists (
    select 1 from vivu.global_chat_history() where body = 'Tin mới cho khách'
  ) or not exists (
    select 1 from vivu.global_chat_messages where body = 'Tin mới cho khách'
  ) then
    raise exception 'Khách chưa đăng nhập phải xem được tin mới trong cửa sổ.';
  end if;
  begin
    perform vivu.global_chat_delete(
      'fc000000-0000-4000-8000-000000000011',
      (select id from vivu.global_chat_messages where body = 'Tin mới cho khách')
    );
    raise exception 'Khách chưa đăng nhập không được xóa tin.';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;
delete from auth.users where id in (
  'fc000000-0000-4000-8000-000000000001', 'fc000000-0000-4000-8000-000000000002'
);
do $$
begin
  if exists (
    select 1 from vivu.global_chat_messages
    where user_id in ('fc000000-0000-4000-8000-000000000001', 'fc000000-0000-4000-8000-000000000002')
  ) or exists (
    select 1 from vivu.global_chat_sessions
    where user_id in ('fc000000-0000-4000-8000-000000000001', 'fc000000-0000-4000-8000-000000000002')
  ) then
    raise exception 'Xóa tài khoản phải xóa tin và phiên chat của tài khoản.';
  end if;
end;
$$;
rollback;
