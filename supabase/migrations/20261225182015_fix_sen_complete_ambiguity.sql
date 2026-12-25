create or replace function vivu.knowledge_bot_complete(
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
  completed_message_id bigint;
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
  returning id into completed_message_id;

  update vivu.knowledge_bot_interactions as interaction
  set question = coalesce(
        nullif(left(interaction_question, 1000), ''),
        saved_question
      ),
      answer = btrim(answer_text),
      answer_message_id = completed_message_id,
      place_id = context_place_id,
      place_name = context_place_name,
      sources = answer_sources,
      answered = coalesce(used_corpus, false),
      generated = coalesce(generated_answer, false),
      via_gemini = coalesce(used_gemini, false),
      answered_at = now()
  where interaction.id = interaction_id;

  return jsonb_build_object(
    'interaction_id', interaction_id,
    'answer_message_id', completed_message_id
  );
end;
$$;