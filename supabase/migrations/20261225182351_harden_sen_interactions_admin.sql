create policy "Admins can read Sen interactions"
on vivu.knowledge_bot_interactions
for select
to authenticated
using ((select vivu.is_feedback_admin()));

revoke all on table vivu.knowledge_bot_interactions
  from public, anon, authenticated;
grant select on table vivu.knowledge_bot_interactions
  to authenticated;

create or replace function vivu.admin_sen_interactions(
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
security invoker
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
    null::text,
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
  order by paged.id desc;
end;
$$;

revoke all on function vivu.admin_sen_interactions(integer, bigint, integer, text)
  from public, anon, authenticated;
grant execute on function vivu.admin_sen_interactions(integer, bigint, integer, text)
  to authenticated;