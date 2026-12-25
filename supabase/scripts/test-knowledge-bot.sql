begin;

insert into auth.users (id, email, raw_user_meta_data)
values ('fb000000-0000-4000-8000-000000000001', 'sen-test@vivu.invalid', '{"full_name":"Kiểm thử Sen"}');
insert into vivu.global_chat_messages (id, user_id, kind, body)
overriding system value
values
  (-9101, 'fb000000-0000-4000-8000-000000000001', 'message', '@Sen giếng Cốc ở đâu?'),
  (-9102, 'fb000000-0000-4000-8000-000000000001', 'message', '@Sen câu 2'),
  (-9103, 'fb000000-0000-4000-8000-000000000001', 'message', '@Sen câu 3'),
  (-9104, 'fb000000-0000-4000-8000-000000000001', 'message', '@Sen câu 4'),
  (-9105, 'fb000000-0000-4000-8000-000000000001', 'message', '@Sen câu 5'),
  (-9106, 'fb000000-0000-4000-8000-000000000001', 'message', '@Sen câu 6');
insert into vivu.knowledge_articles
  (id, title, topic, body, sources, review_status, search_text, content_hash)
values
  ('test-sen-gieng-duyet', 'Giếng kiểm thử đã duyệt', 'kiem-thu',
    'Bài kiểm thử đã duyệt về giếng Cốc ở làng Hoàng Trù, dùng để xác nhận tìm kiếm không dấu hoạt động.',
    '[{"title":"Kiểm thử","url":"https://example.invalid"}]', 'approved',
    'gieng coc kiem thu da duyet lang hoang tru', 'test-approved'),
  ('test-sen-gieng-cho', 'Giếng kiểm thử chờ duyệt', 'kiem-thu',
    'Bài kiểm thử chờ duyệt về giếng Cốc; bài này không bao giờ được trả cho trợ lý ở bất kỳ môi trường nào.',
    '[{"title":"Kiểm thử","url":"https://example.invalid"}]', 'pending',
    'gieng coc kiem thu cho duyet', 'test-pending');
insert into vivu.knowledge_quiz (id, article_id, question, choices, answer, explanation, review_status)
values
  ('test-sen-q-duyet', 'test-sen-gieng-duyet', 'Giếng Cốc ở làng nào?',
    array[' Hoàng Trù ', 'Kim Liên', 'Vinh', 'Nam Đàn'], 0, 'Giếng Cốc ở làng Hoàng Trù.', 'approved'),
  ('test-sen-q-cho', 'test-sen-gieng-duyet', 'Câu hỏi chờ duyệt?',
    array['A', 'B', 'C', 'D'], 1, 'Chưa được công khai.', 'pending'),
  ('test-sen-q-bai-cho', 'test-sen-gieng-cho', 'Câu của bài chờ duyệt?',
    array['A', 'B', 'C', 'D'], 2, 'Bài gốc chưa duyệt.', 'pending');
insert into vivu.knowledge_local_facts (body)
values ('Giếng làng được bà con gọi thân mật là giếng Cốc trong câu chuyện ngày thường.');
insert into vivu.visit_sessions (session_id, visitor_id, day)
values (
  'fb000000-0000-4000-8000-000000000010',
  'fb000000-0000-4000-8000-000000000011',
  current_date
);

set local role service_role;
do $$
declare
  result jsonb;
  i bigint;
begin
  if not exists (
    select 1 from vivu.knowledge_search('gieng coc', null, 20) where id = 'test-sen-gieng-duyet'
  ) then
    raise exception 'Tìm kiếm không dấu phải thấy bài đã duyệt.';
  end if;
  if exists (select 1 from vivu.knowledge_search('gieng coc', null, 20) s
    join vivu.knowledge_articles a using (id) where a.review_status <> 'approved') then
    raise exception 'Không môi trường nào được trả bài chưa duyệt.';
  end if;
  if exists (select 1 from vivu.knowledge_search('', null, 4)) then
    raise exception 'Câu hỏi rỗng không được trả kết quả.';
  end if;
  if not exists (
    select 1 from vivu.knowledge_search('gieng lang', null, 20)
    where id like 'local:%' and body like '%gọi thân mật%'
  ) then
    raise exception 'Tìm kiếm Sen phải thấy câu bản địa đã thêm.';
  end if;

  for i in 1..5 loop
    result := vivu.knowledge_bot_claim('fb000000-0000-4000-8000-000000000001', -9100 - i);
    if not (result ->> 'allowed')::boolean then
      raise exception 'Câu hỏi % phải được phép: %', i, result;
    end if;
  end loop;
  result := vivu.knowledge_bot_claim('fb000000-0000-4000-8000-000000000001', -9101);
  if result ->> 'reason' <> 'duplicate' then
    raise exception 'Câu hỏi trùng phải bị chặn: %', result;
  end if;
  result := vivu.knowledge_bot_claim('fb000000-0000-4000-8000-000000000001', -9106);
  if result ->> 'reason' <> 'quota' or result ->> 'retry_at' is null then
    raise exception 'Câu hỏi thứ 6 trong giờ phải hết lượt: %', result;
  end if;
  if not exists (
    select 1
    from vivu.knowledge_bot_request_daily
    where user_id = 'fb000000-0000-4000-8000-000000000001'
      and day = timezone('Asia/Ho_Chi_Minh', now())::date
      and question_count = 5
  ) then
    raise exception 'Số lượt hỏi Sen theo ngày phải chỉ tăng 5 lần được nhận.';
  end if;

  result := vivu.knowledge_bot_complete(
    (select id from vivu.knowledge_bot_interactions where question_message_id = -9101),
    -9101,
    'giếng Cốc ở đâu?',
    'Giếng Cốc nằm ở làng Hoàng Trù.',
    '[]',
    'model/gieng-coc',
    'Giếng Cốc',
    true,
    true,
    true
  );
  if result ->> 'answer_message_id' is null then
    raise exception 'Hoàn tất câu hỏi Sen phải trả id tin trả lời: %', result;
  end if;
  if not exists (
    select 1
    from vivu.knowledge_bot_interactions
    where question_message_id = -9101
      and question = 'giếng Cốc ở đâu?'
      and answer = 'Giếng Cốc nằm ở làng Hoàng Trù.'
      and place_id = 'model/gieng-coc'
      and answered
      and generated
      and via_gemini
      and answered_at is not null
  ) then
    raise exception 'Nhật ký Sen phải giữ đủ câu hỏi, câu trả lời và ngữ cảnh.';
  end if;
  begin
    insert into vivu.global_chat_messages (kind, body, reply_to)
    values ('bot', 'Trả lời lặp', -9101);
    raise exception 'Mỗi câu hỏi chỉ có một trả lời của Sen.';
  exception when unique_violation then null;
  end;
  begin
    insert into vivu.global_chat_messages (kind, body) values ('bot', 'Không trả lời ai');
    raise exception 'Tin bot phải trả lời một câu hỏi.';
  exception when check_violation then null;
  end;
  begin
    insert into vivu.global_chat_messages (user_id, kind, body, reply_to)
    values ('fb000000-0000-4000-8000-000000000001', 'bot', 'Giả danh Sen', -9102);
    raise exception 'Thành viên không được đứng tên tin bot.';
  exception when check_violation then null;
  end;
end;
$$;

reset role;
set local role anon;
do $$
declare
  content jsonb;
  result jsonb;
begin
  begin
    perform vivu.knowledge_search('gieng coc');
    raise exception 'Khách không được gọi trực tiếp knowledge_search.';
  exception when insufficient_privilege then null;
  end;
  begin
    perform vivu.knowledge_bot_claim('fb000000-0000-4000-8000-000000000001', -9102);
    raise exception 'Khách không được tự cấp lượt hỏi Sen.';
  exception when insufficient_privilege then null;
  end;
  begin
    perform * from vivu.knowledge_bot_interactions;
    raise exception 'Khách không được đọc nội dung nhật ký câu hỏi Sen.';
  exception when insufficient_privilege then null;
  end;
  begin
    perform vivu.knowledge_bot_complete(-1, -1, null, null);
    raise exception 'Khách không được hoàn tất nhật ký câu hỏi Sen.';
  exception when insufficient_privilege then null;
  end;
  begin
    perform * from vivu.admin_sen_interactions();
    raise exception 'Khách chưa đăng nhập không được đọc câu hỏi Sen.';
  exception when insufficient_privilege then null;
  end;

  content := vivu.knowledge_guide_content();
  if not content -> 'articles' @> '[{"id":"test-sen-gieng-duyet"}]'
    or content -> 'articles' @> '[{"id":"test-sen-gieng-cho"}]' then
    raise exception 'Hướng dẫn viên chỉ nhận bài đã duyệt: %', content -> 'articles';
  end if;
  if not content -> 'quiz' @> '[{"id":"test-sen-q-duyet","choices":["Hoàng Trù","Kim Liên","Vinh","Nam Đàn"]}]'
    or content -> 'quiz' @> '[{"id":"test-sen-q-cho"}]'
    or content::text like '%"answer"%' or content::text like '%"explanation"%' then
    raise exception 'Câu đố công khai phải đã duyệt và không lộ đáp án: %', content -> 'quiz';
  end if;
  result := vivu.knowledge_quiz_check('test-sen-q-duyet', 0);
  if result <> '{"correct":true,"answer":0,"explanation":"Giếng Cốc ở làng Hoàng Trù."}'::jsonb then
    raise exception 'Chấm câu đúng sai: %', result;
  end if;
  if (vivu.knowledge_quiz_check('test-sen-q-duyet', 2) ->> 'correct')::boolean
    or vivu.knowledge_quiz_check('test-sen-q-cho', 1) is not null
    or vivu.knowledge_quiz_check('test-sen-q-duyet', 9) is not null then
    raise exception 'Chấm câu sai, câu chờ duyệt hoặc lựa chọn lạ không đúng.';
  end if;
  if not vivu.start_guide_quiz_attempt(
    'fb000000-0000-4000-8000-000000000011',
    'fb000000-0000-4000-8000-000000000010',
    'fb000000-0000-4000-8000-000000000012',
    1
  ) then
    raise exception 'Lượt giải đố không được tạo.';
  end if;
  result := vivu.answer_guide_quiz_question(
    'fb000000-0000-4000-8000-000000000011',
    'fb000000-0000-4000-8000-000000000010',
    'fb000000-0000-4000-8000-000000000012',
    'test-sen-q-duyet',
    0
  );
  if not (result ->> 'recorded')::boolean
    or (result ->> 'correct_count')::integer <> 1
    or (result ->> 'answered_count')::integer <> 1 then
    raise exception 'Kết quả giải đố không được ghi đúng một lần: %', result;
  end if;
  result := vivu.answer_guide_quiz_question(
    'fb000000-0000-4000-8000-000000000011',
    'fb000000-0000-4000-8000-000000000010',
    'fb000000-0000-4000-8000-000000000012',
    'test-sen-q-duyet',
    0
  );
  if (result ->> 'recorded')::boolean is not false then
    raise exception 'Trả lời lại không được cộng thêm điểm: %', result;
  end if;
  begin
    perform 1 from vivu.knowledge_quiz;
    raise exception 'Khách không được đọc bảng câu đố.';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from vivu.knowledge_bot_request_daily;
    raise exception 'Khách không được đọc số lượt hỏi Sen theo tài khoản.';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from vivu.guide_quiz_attempts;
    raise exception 'Khách không được đọc lịch sử giải đố.';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from vivu.knowledge_local_facts;
    raise exception 'Khách không được đọc câu bản địa dành riêng cho admin.';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
set local role service_role;
insert into vivu.knowledge_bot_misses (question, place_id) values ('Giếng Cốc sâu bao nhiêu mét?', 'model/gieng-coc');
insert into vivu.knowledge_bot_misses (question) values ('Sen ơi Sen có ăn cơm chưa?'), ('Sen có người yêu chưa?');

reset role;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"fb000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
do $$
begin
  if exists (select 1 from vivu.knowledge_articles) or exists (select 1 from vivu.knowledge_quiz) then
    raise exception 'Thành viên thường không được đọc tư liệu chờ duyệt.';
  end if;
  if exists (select 1 from vivu.knowledge_bot_misses) then
    raise exception 'Thành viên thường không được đọc câu hỏi Sen chưa trả lời.';
  end if;
  update vivu.knowledge_articles set review_status = 'approved' where id = 'test-sen-gieng-cho';
  begin
    perform vivu.resolve_bot_misses(array[]::bigint[], 'Ghi chú lạ');
    raise exception 'Thành viên thường không được thêm ghi chú cho Sen.';
  exception when insufficient_privilege then null;
  end;
  if exists (select 1 from vivu.knowledge_bot_notes) then
    raise exception 'Thành viên thường không được đọc ghi chú của Sen.';
  end if;
  if exists (select 1 from vivu.knowledge_local_facts) then
    raise exception 'Thành viên thường không được đọc câu bản địa của Sen.';
  end if;
  if exists (select 1 from vivu.knowledge_bot_interactions) then
    raise exception 'Thành viên thường không được đọc nhật ký tương tác Sen.';
  end if;
  begin
    insert into vivu.knowledge_local_facts (body) values ('Thành viên lạ không được thêm câu này.');
    raise exception 'Thành viên thường không được thêm câu bản địa.';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
insert into auth.users (id, email) values ('fb000000-0000-4000-8000-000000000002', 'sen-admin@vivu.invalid');
insert into vivu.admins (user_id) values ('fb000000-0000-4000-8000-000000000002');
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"fb000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
do $$
declare
  article vivu.knowledge_articles;
  quiz_stats record;
  sen_stats record;
  sen_interaction record;
  quiz_attempts bigint;
  local_fact_id bigint;
  local_fact vivu.knowledge_local_facts;
begin
  select * into sen_stats
  from vivu.admin_sen_question_users(30)
  where user_id = 'fb000000-0000-4000-8000-000000000001';
  if sen_stats.user_id is null
    or sen_stats.question_count <> 5
    or sen_stats.recent_question_count <> 5
    or sen_stats.last_asked_at is null then
    raise exception 'Dashboard hỏi Sen không tổng hợp đúng tài khoản: %', row_to_json(sen_stats);
  end if;
  select * into sen_interaction
  from vivu.admin_sen_interactions(30, null, 20, 'all')
  where question_message_id = -9101;
  if sen_interaction.id is null
    or sen_interaction.question <> 'giếng Cốc ở đâu?'
    or sen_interaction.answer <> 'Giếng Cốc nằm ở làng Hoàng Trù.'
    or not sen_interaction.answered
    or sen_interaction.place_id <> 'model/gieng-coc'
    or sen_interaction.answer_message_id is null then
    raise exception 'Admin không đọc đúng nhật ký tương tác Sen: %', row_to_json(sen_interaction);
  end if;
  select * into quiz_stats from vivu.admin_guide_quiz_stats(30);
  if quiz_stats.total_attempts <> 1
    or quiz_stats.completed_attempts <> 1
    or quiz_stats.average_correct <> 1
    or quiz_stats.perfect_attempts <> 1 then
    raise exception 'Dashboard giải đố không tổng hợp đúng kết quả: %', row_to_json(quiz_stats);
  end if;
  select count(*) into quiz_attempts from vivu.admin_guide_quiz_attempts(30);
  if quiz_attempts <> 1 then
    raise exception 'Dashboard giải đố phải có đúng một lượt kiểm thử.';
  end if;
  select * into article from vivu.knowledge_articles where id = 'test-sen-gieng-cho';
  if article.review_status <> 'pending' then
    raise exception 'Thành viên thường không được duyệt bài.';
  end if;
  begin
    update vivu.knowledge_quiz set review_status = 'approved' where id = 'test-sen-q-bai-cho';
    raise exception 'Phải duyệt bài gốc trước câu đố.';
  exception when check_violation then null;
  end;
  begin
    update vivu.knowledge_articles set content_hash = 'gia-mao' where id = 'test-sen-gieng-cho';
    raise exception 'Quản trị chỉ được sửa tiêu đề, nội dung và trạng thái.';
  exception when insufficient_privilege then null;
  end;

  update vivu.knowledge_articles
  set review_status = 'approved', body = article.body || ' Đã biên tập.'
  where id = 'test-sen-gieng-cho'
  returning * into article;
  if article.reviewed_by <> 'fb000000-0000-4000-8000-000000000002' or article.reviewed_at is null
    or article.embedding is not null or article.search_text not like '%da bien tap%' then
    raise exception 'Duyệt và sửa phải ghi người duyệt, làm mới tìm kiếm: %', row_to_json(article);
  end if;
  update vivu.knowledge_quiz set review_status = 'approved' where id = 'test-sen-q-bai-cho';
  update vivu.knowledge_articles set review_status = 'pending' where id = 'test-sen-gieng-cho'
  returning * into article;
  if article.reviewed_by is not null or article.reviewed_at is not null then
    raise exception 'Bỏ duyệt phải xóa dấu duyệt.';
  end if;
  begin
    update vivu.knowledge_quiz set choices = array['A', 'A', 'C', 'D'] where id = 'test-sen-q-cho';
    raise exception 'Lựa chọn trùng phải bị chặn.';
  exception when check_violation then null;
  end;

  insert into vivu.knowledge_local_facts (body)
  values ('  Mỗi nhà ở Hoàng Trù có cách gọi riêng cho giếng làng.  ')
  returning id into local_fact_id;
  select * into local_fact from vivu.knowledge_local_facts where id = local_fact_id;
  if local_fact.body <> 'Mỗi nhà ở Hoàng Trù có cách gọi riêng cho giếng làng.'
    or local_fact.created_by <> 'fb000000-0000-4000-8000-000000000002'
    or local_fact.search_text not like '%moi nha o hoang tru%' then
    raise exception 'Thêm câu bản địa không chuẩn hóa hoặc không lưu admin đúng: %', row_to_json(local_fact);
  end if;
  update vivu.knowledge_local_facts
  set body = 'Bà con Hoàng Trù gọi giếng chung theo nhiều tên thân mật.'
  where id = local_fact_id
  returning * into local_fact;
  if local_fact.updated_by <> 'fb000000-0000-4000-8000-000000000002'
    or local_fact.embedding is not null or local_fact.search_text not like '%ba con hoang tru%' then
    raise exception 'Sửa câu bản địa không làm mới người sửa và tìm kiếm: %', row_to_json(local_fact);
  end if;
  begin
    insert into vivu.knowledge_local_facts (body) values ('Câu một.
Câu hai.');
    raise exception 'Câu bản địa không được chứa xuống dòng.';
  exception when check_violation then null;
  end;
  delete from vivu.knowledge_local_facts where id = local_fact_id;
  if found then
    null;
  else
    raise exception 'Admin phải xóa được câu bản địa.';
  end if;

  update vivu.knowledge_bot_misses set resolved_at = '2000-01-01'
  where question = 'Giếng Cốc sâu bao nhiêu mét?';
  if not exists (
    select 1 from vivu.knowledge_bot_misses
    where question = 'Giếng Cốc sâu bao nhiêu mét?'
      and resolved_by = 'fb000000-0000-4000-8000-000000000002' and resolved_at > now() - interval '1 minute'
  ) then
    raise exception 'Đánh dấu xử lý câu hỏi phải ghi người và thời điểm từ server.';
  end if;
  begin
    update vivu.knowledge_bot_misses set question = 'Sửa câu hỏi';
    raise exception 'Quản trị chỉ được đánh dấu xử lý câu hỏi.';
  exception when insufficient_privilege then null;
  end;
end;
$$;

do $$
declare
  ids bigint[];
  result record;
  first_note bigint;
begin
  select array_agg(id) into ids from vivu.knowledge_bot_misses
  where question in ('Sen ơi Sen có ăn cơm chưa?', 'Sen có người yêu chưa?');
  select * into result from vivu.resolve_bot_misses(ids, '  Câu hỏi đời tư về Sen: đáp vui rằng Sen là trợ lý ảo.  ');
  first_note := result.note_id;
  if result.resolved_count <> 2 or result.note_id is null then
    raise exception 'Xử lý nhiều câu phải đánh dấu đủ và tạo ghi chú: %', row_to_json(result);
  end if;
  if (select count(*) from vivu.knowledge_bot_misses
      where id = any (ids) and resolved_note_id = result.note_id
        and resolved_by = 'fb000000-0000-4000-8000-000000000002') <> 2 then
    raise exception 'Câu đã xử lý phải gắn ghi chú và người xử lý.';
  end if;
  if not exists (select 1 from vivu.knowledge_bot_notes where id = result.note_id
      and body = 'Câu hỏi đời tư về Sen: đáp vui rằng Sen là trợ lý ảo.'
      and created_by = 'fb000000-0000-4000-8000-000000000002') then
    raise exception 'Ghi chú phải được cắt khoảng trắng và ghi người tạo.';
  end if;
  select * into result from vivu.resolve_bot_misses(ids, null);
  if result.resolved_count <> 0 or result.note_id is not null then
    raise exception 'Xử lý lại câu đã xong không được đổi gì.';
  end if;
  begin
    insert into vivu.knowledge_bot_notes (body, created_by)
    values ('Giả mạo', 'fb000000-0000-4000-8000-000000000001');
    raise exception 'Không được tự đặt người tạo ghi chú.';
  exception when insufficient_privilege then null;
  end;
  insert into vivu.knowledge_bot_notes (body) values ('Ghi chú tạm') returning id into first_note;
  delete from vivu.knowledge_bot_notes where id = first_note;
  if not found then
    raise exception 'Admin phải xóa được ghi chú.';
  end if;
end;
$$;

reset role;
set local role service_role;
do $$
begin
  if not exists (select 1 from vivu.knowledge_bot_notes) then
    raise exception 'Function chat-bot (service_role) phải đọc được ghi chú.';
  end if;
end;
$$;

reset role;
select 'knowledge bot ok' as result;
rollback;
