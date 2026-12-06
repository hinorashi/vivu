-- Kho kiến thức Quê Bác đã kiểm duyệt cho trợ lý @Sen trong chat chung.
create extension if not exists vector with schema extensions;

create table vivu.knowledge_articles (
  id text primary key check (id ~ '^[a-z0-9-]+$'),
  title text not null check (char_length(title) between 3 and 120),
  topic text not null,
  body text not null check (char_length(body) between 80 and 1200),
  place_ids text[] not null default '{}',
  sources jsonb not null check (jsonb_typeof(sources) = 'array' and jsonb_array_length(sources) > 0),
  review_status text not null default 'pending'
    check (review_status in ('pending', 'approved', 'retired')),
  search_text text not null,
  fts tsvector generated always as (to_tsvector('simple', search_text)) stored,
  embedding extensions.vector(1536),
  content_hash text not null,
  updated_at timestamptz not null default now()
);
create index knowledge_articles_fts_idx on vivu.knowledge_articles using gin (fts);

alter table vivu.knowledge_articles enable row level security;
revoke all on vivu.knowledge_articles from public, anon, authenticated;
grant select, insert, update, delete on vivu.knowledge_articles to service_role;

-- Hybrid search (full-text + semantic) merged with Reciprocal Rank Fusion.
-- query_text should already be accent-folded by the caller; words are OR-ed.
create function vivu.knowledge_search(
  query_text text,
  query_embedding extensions.vector(1536) default null,
  match_count integer default 4,
  include_pending boolean default false
)
returns table (id text, title text, body text, place_ids text[], sources jsonb, score double precision)
language sql stable security invoker set search_path = ''
as $$
  with visible as (
    select a.* from vivu.knowledge_articles a
    where a.review_status = 'approved'
      or (include_pending and a.review_status = 'pending')
  ),
  query as (
    select to_tsquery('simple', string_agg(quote_literal(lexeme), ' | ')) as q
    from unnest(tsvector_to_array(to_tsvector('simple', coalesce(query_text, '')))) as lexeme
  ),
  full_text as (
    select v.id, row_number() over (order by ts_rank_cd(v.fts, query.q) desc) as rank_ix
    from visible v, query
    where query.q is not null and v.fts operator(pg_catalog.@@) query.q
    order by rank_ix
    limit least(greatest(match_count, 1), 20) * 2
  ),
  semantic as (
    select v.id,
      row_number() over (order by v.embedding operator(extensions.<=>) query_embedding) as rank_ix
    from visible v
    where query_embedding is not null and v.embedding is not null
    order by rank_ix
    limit least(greatest(match_count, 1), 20) * 2
  )
  select v.id, v.title, v.body, v.place_ids, v.sources,
    (coalesce(1.0 / (50 + ft.rank_ix), 0.0) + coalesce(1.0 / (50 + s.rank_ix), 0.0))::double precision as score
  from full_text ft
  full outer join semantic s on s.id = ft.id
  join visible v on v.id = coalesce(ft.id, s.id)
  order by score desc
  limit least(greatest(match_count, 1), 20);
$$;
revoke all on function vivu.knowledge_search(text, extensions.vector, integer, boolean)
  from public, anon, authenticated;
grant execute on function vivu.knowledge_search(text, extensions.vector, integer, boolean)
  to service_role;

-- Chat: Sen replies publicly so later visitors can read them inside the history window.
alter table vivu.global_chat_messages drop constraint global_chat_messages_kind_check;
alter table vivu.global_chat_messages drop constraint global_chat_body;
alter table vivu.global_chat_messages alter column user_id drop not null;
alter table vivu.global_chat_messages
  add column reply_to bigint references vivu.global_chat_messages (id) on delete cascade,
  add column sources jsonb;
alter table vivu.global_chat_messages
  add constraint global_chat_messages_kind_check
    check (kind in ('message', 'join', 'leave', 'bot')),
  add constraint global_chat_bot_author check ((kind = 'bot') = (user_id is null)),
  add constraint global_chat_body check (
    (kind = 'message' and body is not null and body = btrim(body)
      and char_length(body) between 1 and 1000 and reply_to is null and sources is null)
    or (kind in ('join', 'leave') and body is null and reply_to is null and sources is null)
    or (kind = 'bot' and body is not null and char_length(body) between 1 and 2000
      and reply_to is not null
      and (sources is null or jsonb_typeof(sources) = 'array'))
  );
create unique index global_chat_messages_bot_reply_idx
  on vivu.global_chat_messages (reply_to) where kind = 'bot';
grant select, insert on vivu.global_chat_messages to service_role;

drop function vivu.global_chat_history(bigint, bigint);
drop function private.global_chat_history(bigint, bigint);

create function private.global_chat_history(after_id bigint, before_id bigint)
returns table (
  id bigint, user_id uuid, kind text, body text, created_at timestamptz,
  display_name text, reply_to bigint, sources jsonb
)
language sql stable security definer set search_path = ''
as $$
  select m.id, m.user_id, m.kind, m.body, m.created_at,
    case when m.kind = 'bot' then 'Sen'
      else coalesce(nullif(p.display_name, ''), 'Thành viên Vi Vu') end,
    m.reply_to, m.sources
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
  display_name text, reply_to bigint, sources jsonb
)
language sql stable security invoker set search_path = ''
as $$ select * from private.global_chat_history(after_id, before_id); $$;
revoke all on function vivu.global_chat_history(bigint, bigint) from public, anon, authenticated;
grant execute on function vivu.global_chat_history(bigint, bigint) to anon, authenticated;

create or replace function private.global_chat_delete(session_id uuid, target_message_id bigint)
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
  if not found or message_kind not in ('message', 'bot') then
    raise exception 'Tin nhắn không tồn tại hoặc đã được xóa.' using errcode = '22023';
  end if;
  -- Bot replies have no author, so only admins may remove them.
  if message_user is distinct from caller and not exists (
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

-- Per-member hourly quota for questions sent to Sen.
create table vivu.knowledge_bot_requests (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  message_id bigint unique references vivu.global_chat_messages (id) on delete set null,
  created_at timestamptz not null default now()
);
create index knowledge_bot_requests_user_idx on vivu.knowledge_bot_requests (user_id, created_at);
alter table vivu.knowledge_bot_requests enable row level security;
revoke all on vivu.knowledge_bot_requests from public, anon, authenticated;
grant select, insert, delete on vivu.knowledge_bot_requests to service_role;

create function vivu.knowledge_bot_claim(
  requester uuid, question_id bigint, hourly_limit integer default 5
)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  used integer;
  oldest timestamptz;
begin
  if requester is null or question_id is null or hourly_limit < 1 then
    raise exception 'Yêu cầu hỏi Sen không hợp lệ.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(834218, hashtext(requester::text));
  if exists (select 1 from vivu.knowledge_bot_requests where message_id = question_id) then
    return jsonb_build_object('allowed', false, 'reason', 'duplicate');
  end if;
  select count(*), min(created_at) into used, oldest
  from vivu.knowledge_bot_requests
  where user_id = requester and created_at > now() - interval '1 hour';
  if used >= hourly_limit then
    return jsonb_build_object(
      'allowed', false, 'reason', 'quota', 'retry_at', oldest + interval '1 hour'
    );
  end if;
  insert into vivu.knowledge_bot_requests (user_id, message_id) values (requester, question_id);
  delete from vivu.knowledge_bot_requests where created_at < now() - interval '1 day';
  return jsonb_build_object('allowed', true, 'remaining', hourly_limit - used - 1);
end;
$$;
revoke all on function vivu.knowledge_bot_claim(uuid, bigint, integer) from public, anon, authenticated;
grant execute on function vivu.knowledge_bot_claim(uuid, bigint, integer) to service_role;
