create table vivu.guide_quiz_attempts (
  id uuid primary key,
  session_id uuid not null references vivu.visit_sessions (session_id) on delete cascade,
  visitor_id uuid not null,
  question_count smallint not null check (question_count between 1 and 5),
  answered_question_keys text[] not null default array[]::text[],
  correct_count smallint not null default 0,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint guide_quiz_attempt_score
    check (
      cardinality(answered_question_keys) between 0 and question_count
      and correct_count between 0 and cardinality(answered_question_keys)
      and (
        completed_at is null
        or cardinality(answered_question_keys) = question_count
      )
    )
);

create index guide_quiz_attempts_session_idx
  on vivu.guide_quiz_attempts (session_id);
create index guide_quiz_attempts_started_idx
  on vivu.guide_quiz_attempts (started_at desc);

alter table vivu.guide_quiz_attempts enable row level security;
revoke all on table vivu.guide_quiz_attempts
  from public, anon, authenticated;

create function private.start_guide_quiz_attempt(
  visitor_key uuid,
  session_key uuid,
  attempt_key uuid,
  question_total integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing_question_count integer;
  existing_session_id uuid;
  existing_visitor_id uuid;
begin
  if visitor_key is null or session_key is null or attempt_key is null then
    raise exception 'Thiếu mã phiên giải đố.';
  end if;
  if question_total is null or question_total not between 1 and 5 then
    raise exception 'Số câu giải đố phải từ 1 đến 5.';
  end if;
  if not exists (
    select 1
    from vivu.visit_sessions
    where session_id = session_key
      and visitor_id = visitor_key
      and created_at >= now() - interval '90 days'
  ) then
    raise exception 'Không tìm thấy lượt truy cập hợp lệ cho vòng giải đố.';
  end if;
  select
    attempt.question_count,
    attempt.session_id,
    attempt.visitor_id
  into
    existing_question_count,
    existing_session_id,
    existing_visitor_id
  from vivu.guide_quiz_attempts as attempt
  where attempt.id = attempt_key;

  if found then
    return existing_question_count = question_total
      and existing_session_id = session_key
      and existing_visitor_id = visitor_key;
  end if;
  if (
    select count(*)
    from vivu.guide_quiz_attempts
    where session_id = session_key
  ) >= 100 then
    raise exception 'Tab hiện tại đã mở quá 100 vòng giải đố.';
  end if;

  insert into vivu.guide_quiz_attempts (
    id,
    session_id,
    visitor_id,
    question_count
  )
  values (
    attempt_key,
    session_key,
    visitor_key,
    question_total
  )
  on conflict (id) do nothing;
  return true;
end;
$$;
revoke all on function private.start_guide_quiz_attempt(uuid, uuid, uuid, integer)
  from public, anon, authenticated;
grant execute on function private.start_guide_quiz_attempt(uuid, uuid, uuid, integer)
  to anon, authenticated;

create function vivu.start_guide_quiz_attempt(
  visitor_key uuid,
  session_key uuid,
  attempt_key uuid,
  question_total integer
)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select private.start_guide_quiz_attempt(visitor_key, session_key, attempt_key, question_total);
$$;
revoke all on function vivu.start_guide_quiz_attempt(uuid, uuid, uuid, integer)
  from public, anon, authenticated;
grant execute on function vivu.start_guide_quiz_attempt(uuid, uuid, uuid, integer)
  to anon, authenticated;

create function private.answer_guide_quiz_question(
  visitor_key uuid,
  session_key uuid,
  attempt_key uuid,
  question_id text,
  choice integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  attempt vivu.guide_quiz_attempts%rowtype;
  result jsonb;
  question_key text;
  next_correct_count integer;
  next_answered_keys text[];
begin
  if visitor_key is null or session_key is null or attempt_key is null
    or question_id is null or question_id = '' or choice is null then
    raise exception 'Thiếu dữ liệu trả lời giải đố.';
  end if;

  select current_attempt.*
  into attempt
  from vivu.guide_quiz_attempts as current_attempt
  where current_attempt.id = attempt_key
    and current_attempt.session_id = session_key
    and current_attempt.visitor_id = visitor_key
  for update;

  if not found then
    raise exception 'Không tìm thấy lượt giải đố hợp lệ.';
  end if;
  question_key := md5('guide-quiz:' || question_id);
  result := private.knowledge_quiz_check(question_id, choice);
  if result is null then
    raise exception 'Câu đố không còn khả dụng.';
  end if;
  if question_key = any(attempt.answered_question_keys) then
    return result || jsonb_build_object(
      'recorded', false,
      'correct_count', attempt.correct_count,
      'answered_count', cardinality(attempt.answered_question_keys)
    );
  end if;
  if attempt.completed_at is not null then
    raise exception 'Vòng giải đố đã hoàn thành.';
  end if;
  if cardinality(attempt.answered_question_keys) >= attempt.question_count then
    raise exception 'Vòng giải đố đã đủ số câu.';
  end if;

  next_correct_count := attempt.correct_count
    + case when (result ->> 'correct')::boolean then 1 else 0 end;
  next_answered_keys := array_append(attempt.answered_question_keys, question_key);

  update vivu.guide_quiz_attempts
  set correct_count = next_correct_count,
      answered_question_keys = next_answered_keys,
      completed_at = case
        when cardinality(next_answered_keys) = question_count then now()
        else null
      end
  where id = attempt.id;

  return result || jsonb_build_object(
    'recorded', true,
    'correct_count', next_correct_count,
    'answered_count', cardinality(next_answered_keys)
  );
end;
$$;
revoke all on function private.answer_guide_quiz_question(uuid, uuid, uuid, text, integer)
  from public, anon, authenticated;
grant execute on function private.answer_guide_quiz_question(uuid, uuid, uuid, text, integer)
  to anon, authenticated;

create function vivu.answer_guide_quiz_question(
  visitor_key uuid,
  session_key uuid,
  attempt_key uuid,
  question_id text,
  choice integer
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.answer_guide_quiz_question(
    visitor_key,
    session_key,
    attempt_key,
    question_id,
    choice
  );
$$;
revoke all on function vivu.answer_guide_quiz_question(uuid, uuid, uuid, text, integer)
  from public, anon, authenticated;
grant execute on function vivu.answer_guide_quiz_question(uuid, uuid, uuid, text, integer)
  to anon, authenticated;

create function vivu.admin_guide_quiz_stats(day_count integer default 30)
returns table (
  total_attempts bigint,
  completed_attempts bigint,
  average_correct numeric,
  perfect_attempts bigint
)
language plpgsql
stable
security definer
set search_path = vivu, pg_temp
as $$
declare
  first_day date := timezone('Asia/Ho_Chi_Minh', now())::date - (day_count - 1);
begin
  if not vivu.is_feedback_admin() then
    raise exception 'Bạn không có quyền quản trị.';
  end if;
  if day_count < 1 or day_count > 90 then
    raise exception 'Số ngày phải từ 1 đến 90.';
  end if;

  return query
  with attempts as (
    select correct_count, question_count, completed_at
    from vivu.guide_quiz_attempts
    where timezone('Asia/Ho_Chi_Minh', started_at)::date >= first_day
  )
  select
    count(*)::bigint,
    count(*) filter (where completed_at is not null)::bigint,
    coalesce(
      avg(correct_count::numeric / question_count::numeric) filter (where completed_at is not null),
      0
    ),
    count(*) filter (
      where completed_at is not null and correct_count = question_count
    )::bigint
  from attempts;
end;
$$;
revoke all on function vivu.admin_guide_quiz_stats(integer)
  from public, anon, authenticated;
grant execute on function vivu.admin_guide_quiz_stats(integer) to authenticated;

create function vivu.admin_guide_quiz_attempts(day_count integer default 30)
returns table (
  question_count smallint,
  correct_count smallint,
  started_at timestamptz,
  completed_at timestamptz
)
language plpgsql
stable
security definer
set search_path = vivu, pg_temp
as $$
declare
  first_day date := timezone('Asia/Ho_Chi_Minh', now())::date - (day_count - 1);
begin
  if not vivu.is_feedback_admin() then
    raise exception 'Bạn không có quyền quản trị.';
  end if;
  if day_count < 1 or day_count > 90 then
    raise exception 'Số ngày phải từ 1 đến 90.';
  end if;

  return query
  select
    attempt.question_count,
    attempt.correct_count,
    attempt.started_at,
    attempt.completed_at
  from vivu.guide_quiz_attempts as attempt
  where timezone('Asia/Ho_Chi_Minh', attempt.started_at)::date >= first_day
  order by attempt.started_at desc
  limit 20;
end;
$$;
revoke all on function vivu.admin_guide_quiz_attempts(integer)
  from public, anon, authenticated;
grant execute on function vivu.admin_guide_quiz_attempts(integer) to authenticated;