create table vivu.knowledge_bot_interactions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  question_message_id bigint unique references vivu.global_chat_messages (id) on delete set null,
  answer_message_id bigint unique references vivu.global_chat_messages (id) on delete set null,
  question text not null
    check (char_length(question) between 1 and 1000),
  answer text
    check (answer is null or char_length(answer) between 1 and 2000),
  place_id text
    check (place_id is null or char_length(place_id) between 1 and 200),
  place_name text
    check (place_name is null or char_length(place_name) between 1 and 80),
  sources jsonb
    check (sources is null or jsonb_typeof(sources) = 'array'),
  answered boolean not null default false,
  generated boolean not null default false,
  via_gemini boolean not null default false,
  created_at timestamptz not null default now(),
  answered_at timestamptz
);

create index knowledge_bot_interactions_created_idx
  on vivu.knowledge_bot_interactions (created_at desc, id desc);
create index knowledge_bot_interactions_user_created_idx
  on vivu.knowledge_bot_interactions (user_id, created_at desc);

alter table vivu.knowledge_bot_interactions enable row level security;
revoke all on table vivu.knowledge_bot_interactions
  from public, anon, authenticated;
grant select, insert, update, delete on table vivu.knowledge_bot_interactions
  to service_role;
grant usage, select on sequence vivu.knowledge_bot_interactions_id_seq
  to service_role;

create or replace function vivu.knowledge_bot_claim(
  requester uuid,
  question_id bigint,
  hourly_limit integer default 5
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  used integer;
  oldest timestamptz;
  interaction_id bigint;
  question_body text;
  request_day date := timezone('Asia/Ho_Chi_Minh', now())::date;
begin
  if requester is null or question_id is null or hourly_limit < 1 then
    raise exception 'Yêu cầu hỏi Sen không hợp lệ.' using errcode = '22023';
  end if;
  select message.body into question_body
  from vivu.global_chat_messages as message
  where message.id = question_id
    and message.user_id = requester
    and message.kind = 'message';
  if not found or question_body is null then
    raise exception 'Không tìm thấy câu hỏi gửi Sen.' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(834218, hashtext(requester::text));
  if exists (
    select 1
    from vivu.knowledge_bot_requests
    where message_id = question_id
  ) then
    return jsonb_build_object('allowed', false, 'reason', 'duplicate');
  end if;
  select count(*), min(created_at) into used, oldest
  from vivu.knowledge_bot_requests
  where user_id = requester
    and created_at > now() - interval '1 hour';
  if used >= hourly_limit then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'quota',
      'retry_at', oldest + interval '1 hour'
    );
  end if;

  insert into vivu.knowledge_bot_requests (user_id, message_id)
  values (requester, question_id);

  insert into vivu.knowledge_bot_request_daily (
    user_id,
    day,
    question_count,
    last_asked_at
  )
  values (
    requester,
    request_day,
    1,
    now()
  )
  on conflict (user_id, day) do update
  set question_count = vivu.knowledge_bot_request_daily.question_count + 1,
      last_asked_at = greatest(
        vivu.knowledge_bot_request_daily.last_asked_at,
        excluded.last_asked_at
      );

  insert into vivu.knowledge_bot_interactions (
    user_id,
    question_message_id,
    question
  )
  values (requester, question_id, question_body)
  returning id into interaction_id;

  delete from vivu.knowledge_bot_requests
  where created_at < now() - interval '1 day';
  return jsonb_build_object(
    'allowed', true,
    'remaining', hourly_limit - used - 1,
    'interaction_id', interaction_id
  );
end;
$$;

revoke all on function vivu.knowledge_bot_claim(uuid, bigint, integer)
  from public, anon, authenticated;
grant execute on function vivu.knowledge_bot_claim(uuid, bigint, integer)
  to service_role;

create function vivu.knowledge_bot_complete(
  interaction_id bigint,
  question_id bigint,
  interaction_question text,
  answer_text text,
  answer_sources jsonb default null,
  context_place_id text default null,
  context_place_name text default null,
  used_corpus boolean default false,
  generated_answer boolean default false,
  used_gemini boolean default false
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  answer_message_id bigint;
  saved_question text;
begin
  if interaction_id is null
    or question_id is null
    or answer_text is null
    or char_length(btrim(answer_text)) not between 1 and 2000
    or (answer_sources is not null and jsonb_typeof(answer_sources) <> 'array')
    or (context_place_id is not null and char_length(context_place_id) not between 1 and 200)
    or (context_place_name is not null and char_length(context_place_name) not between 1 and 80)
  then
    raise exception 'Dữ liệu hoàn tất câu hỏi Sen không hợp lệ.' using errcode = '22023';
  end if;

  select interaction.question into saved_question
  from vivu.knowledge_bot_interactions as interaction
  where interaction.id = interaction_id
    and interaction.question_message_id = question_id
    and interaction.answer_message_id is null
  for update;
  if not found then
    raise exception 'Không tìm thấy nhật ký câu hỏi Sen đang chờ.' using errcode = '22023';
  end if;

  insert into vivu.global_chat_messages (
    kind,
    body,
    reply_to,
    sources
  )
  values (
    'bot',
    btrim(answer_text),
    question_id,
    answer_sources
  )
  returning id into answer_message_id;

  update vivu.knowledge_bot_interactions
  set question = coalesce(
        nullif(left(interaction_question, 1000), ''),
        saved_question
      ),
      answer = btrim(answer_text),
      answer_message_id = answer_message_id,
      place_id = context_place_id,
      place_name = context_place_name,
      sources = answer_sources,
      answered = coalesce(used_corpus, false),
      generated = coalesce(generated_answer, false),
      via_gemini = coalesce(used_gemini, false),
      answered_at = now()
  where id = interaction_id;

  return jsonb_build_object(
    'interaction_id', interaction_id,
    'answer_message_id', answer_message_id
  );
end;
$$;

revoke all on function vivu.knowledge_bot_complete(
  bigint, bigint, text, text, jsonb, text, text, boolean, boolean, boolean
) from public, anon, authenticated;
grant execute on function vivu.knowledge_bot_complete(
  bigint, bigint, text, text, jsonb, text, text, boolean, boolean, boolean
) to service_role;

create function vivu.admin_sen_interactions(
  day_count integer default 30,
  before_interaction_id bigint default null,
  page_size integer default 20,
  answer_filter text default 'all'
)
returns table (
  id bigint,
  user_id uuid,
  display_name text,
  email text,
  question text,
  answer text,
  place_id text,
  place_name text,
  sources jsonb,
  answered boolean,
  generated boolean,
  via_gemini boolean,
  created_at timestamptz,
  answered_at timestamptz,
  question_message_id bigint,
  answer_message_id bigint,
  has_more boolean,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = vivu, pg_temp
as $$
begin
  if not vivu.is_feedback_admin() then
    raise exception 'Bạn không có quyền quản trị.';
  end if;
  if day_count < 1 or day_count > 3660 then
    raise exception 'Số ngày phải từ 1 đến 3660.';
  end if;
  if page_size < 1 or page_size > 100 then
    raise exception 'Số bản ghi mỗi trang phải từ 1 đến 100.';
  end if;
  if answer_filter not in ('all', 'sourced', 'fallback', 'pending') then
    raise exception 'Bộ lọc câu trả lời không hợp lệ.';
  end if;

  return query
  with visible as (
    select interaction.*
    from vivu.knowledge_bot_interactions as interaction
    where interaction.created_at >= now() - make_interval(days => day_count)
      and (before_interaction_id is null or interaction.id < before_interaction_id)
      and (
        answer_filter = 'all'
        or (answer_filter = 'sourced' and interaction.answered)
        or (
          answer_filter = 'fallback'
          and interaction.answer is not null
          and not interaction.answered
        )
        or (answer_filter = 'pending' and interaction.answer is null)
      )
  ),
  page_plus as (
    select visible.*
    from visible
    order by visible.id desc
    limit page_size + 1
  ),
  paged as (
    select page_plus.*
    from page_plus
    order by page_plus.id desc
    limit page_size
  )
  select
    paged.id,
    paged.user_id,
    coalesce(profile.display_name, 'Thành viên Vi Vu')::text,
    auth_user.email::text,
    paged.question,
    paged.answer,
    paged.place_id,
    paged.place_name,
    paged.sources,
    paged.answered,
    paged.generated,
    paged.via_gemini,
    paged.created_at,
    paged.answered_at,
    paged.question_message_id,
    paged.answer_message_id,
    (select count(*) > page_size from page_plus),
    (select count(*) from visible)
  from paged
  left join vivu.profiles as profile on profile.id = paged.user_id
  left join auth.users as auth_user on auth_user.id = paged.user_id
  order by paged.id desc;
end;
$$;

revoke all on function vivu.admin_sen_interactions(integer, bigint, integer, text)
  from public, anon, authenticated;
grant execute on function vivu.admin_sen_interactions(integer, bigint, integer, text)
  to authenticated;