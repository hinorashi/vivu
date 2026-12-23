create table vivu.knowledge_bot_request_daily (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  question_count integer not null check (question_count > 0),
  last_asked_at timestamptz not null,
  primary key (user_id, day)
);

create index knowledge_bot_request_daily_day_idx
  on vivu.knowledge_bot_request_daily (day desc);

alter table vivu.knowledge_bot_request_daily enable row level security;
revoke all on table vivu.knowledge_bot_request_daily
  from public, anon, authenticated;
grant select, insert, update, delete on table vivu.knowledge_bot_request_daily
  to service_role;

insert into vivu.knowledge_bot_request_daily (
  user_id,
  day,
  question_count,
  last_asked_at
)
select
  request.user_id,
  timezone('Asia/Ho_Chi_Minh', request.created_at)::date,
  count(*)::integer,
  max(request.created_at)
from vivu.knowledge_bot_requests as request
group by
  request.user_id,
  timezone('Asia/Ho_Chi_Minh', request.created_at)::date
on conflict (user_id, day) do update
set question_count = greatest(
      vivu.knowledge_bot_request_daily.question_count,
      excluded.question_count
    ),
    last_asked_at = greatest(
      vivu.knowledge_bot_request_daily.last_asked_at,
      excluded.last_asked_at
    );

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
  request_day date := timezone('Asia/Ho_Chi_Minh', now())::date;
begin
  if requester is null or question_id is null or hourly_limit < 1 then
    raise exception 'Yêu cầu hỏi Sen không hợp lệ.' using errcode = '22023';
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

  delete from vivu.knowledge_bot_requests
  where created_at < now() - interval '1 day';
  return jsonb_build_object('allowed', true, 'remaining', hourly_limit - used - 1);
end;
$$;

revoke all on function vivu.knowledge_bot_claim(uuid, bigint, integer)
  from public, anon, authenticated;
grant execute on function vivu.knowledge_bot_claim(uuid, bigint, integer)
  to service_role;

create function vivu.admin_sen_question_users(day_count integer default 30)
returns table (
  user_id uuid,
  display_name text,
  email text,
  question_count bigint,
  recent_question_count bigint,
  last_asked_at timestamptz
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
  if day_count < 1 or day_count > 366 then
    raise exception 'Số ngày phải từ 1 đến 366.';
  end if;

  return query
  select
    totals.user_id,
    coalesce(profile.display_name, 'Thành viên Vi Vu') as display_name,
    auth_user.email::text,
    totals.question_count,
    totals.recent_question_count,
    totals.last_asked_at
  from (
    select
      daily.user_id,
      sum(daily.question_count)::bigint as question_count,
      coalesce(sum(daily.question_count) filter (where daily.day >= first_day), 0)::bigint
        as recent_question_count,
      max(daily.last_asked_at) as last_asked_at
    from vivu.knowledge_bot_request_daily as daily
    group by daily.user_id
  ) as totals
  left join vivu.profiles as profile on profile.id = totals.user_id
  left join auth.users as auth_user on auth_user.id = totals.user_id
  order by totals.recent_question_count desc, totals.question_count desc, totals.last_asked_at desc;
end;
$$;

revoke all on function vivu.admin_sen_question_users(integer)
  from public, anon, authenticated;
grant execute on function vivu.admin_sen_question_users(integer)
  to authenticated;