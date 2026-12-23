alter table vivu.visit_sessions
  add column if not exists active_seconds bigint not null default 0
    check (active_seconds >= 0),
  add column if not exists feature_counts jsonb not null default '{}'::jsonb
    check (jsonb_typeof(feature_counts) = 'object'),
  add column if not exists visited_place_ids text[] not null default array[]::text[],
  add column if not exists last_activity_at timestamptz not null default now();

create index if not exists visit_sessions_created_at_idx
  on vivu.visit_sessions (created_at);
create index if not exists visit_sessions_day_idx
  on vivu.visit_sessions (day);

create or replace function vivu.record_visit(visitor_key uuid, session_key uuid)
returns table (
  today_visits bigint,
  total_visits bigint,
  unique_visitors bigint
)
language plpgsql
security definer
set search_path = vivu, pg_temp
as $function$
declare
  current_day date := timezone('Asia/Ho_Chi_Minh', now())::date;
  new_session integer;
  new_visitor integer;
begin
  if visitor_key is null or session_key is null then
    raise exception 'Thiếu mã khách hoặc mã phiên.';
  end if;

  delete from vivu.visit_sessions
  where created_at < now() - interval '90 days';

  insert into vivu.visit_sessions (session_id, visitor_id, day)
  values (session_key, visitor_key, current_day)
  on conflict (session_id) do nothing;
  get diagnostics new_session = row_count;

  if new_session = 1 then
    insert into vivu.visit_visitors (visitor_id)
    values (visitor_key)
    on conflict (visitor_id) do nothing;
    get diagnostics new_visitor = row_count;

    insert into vivu.visit_daily (day, visits)
    values (current_day, 1)
    on conflict (day) do update
      set visits = vivu.visit_daily.visits + 1,
          updated_at = now();

    insert into vivu.visit_totals (id, total_visits, unique_visitors)
    values (1, 1, new_visitor)
    on conflict (id) do update
      set total_visits = vivu.visit_totals.total_visits + 1,
          unique_visitors = vivu.visit_totals.unique_visitors + excluded.unique_visitors,
          updated_at = now();
  end if;

  return query
    select
      coalesce((
        select daily.visits
        from vivu.visit_daily as daily
        where daily.day = current_day
      ), 0)::bigint,
      coalesce((
        select totals.total_visits
        from vivu.visit_totals as totals
        where totals.id = 1
      ), 0)::bigint,
      coalesce((
        select totals.unique_visitors
        from vivu.visit_totals as totals
        where totals.id = 1
      ), 0)::bigint;
end;
$function$;

revoke all on function vivu.record_visit(uuid, uuid) from public, anon, authenticated;
grant execute on function vivu.record_visit(uuid, uuid) to anon, authenticated;

create or replace function vivu.record_visit_activity(
  visitor_key uuid,
  session_key uuid,
  active_seconds bigint,
  feature_counts jsonb default '{}'::jsonb,
  visited_place_ids text[] default array[]::text[]
)
returns boolean
language plpgsql
security definer
set search_path = vivu, pg_temp
as $function$
declare
  allowed_features constant text[] := array['walk', 'fly', 'tour360', 'feedback', 'minimap'];
  session_created_at timestamptz;
  elapsed_seconds bigint;
  current_active_seconds bigint;
  current_features jsonb;
  current_places text[];
  merged_features jsonb;
  merged_places text[];
  feature_name text;
  feature_count_text text;
  feature_count bigint;
  existing_feature_count bigint;
  place_id text;
begin
  if visitor_key is null or session_key is null then
    raise exception 'Thiếu mã khách hoặc mã phiên.';
  end if;
  if active_seconds is null or active_seconds < 0 or active_seconds > 604800 then
    raise exception 'Thời gian hoạt động phải từ 0 đến 604800 giây.';
  end if;
  if feature_counts is null
    or jsonb_typeof(feature_counts) <> 'object'
    or jsonb_object_length(feature_counts) > 5 then
    raise exception 'Số liệu tính năng không hợp lệ.';
  end if;
  if visited_place_ids is null or cardinality(visited_place_ids) > 100 then
    raise exception 'Danh sách địa điểm không hợp lệ.';
  end if;

  for feature_name, feature_count_text in
    select item.key, item.value
    from jsonb_each_text(feature_counts) as item
  loop
    if not feature_name = any(allowed_features) then
      raise exception 'Tính năng không được hỗ trợ: %.', feature_name;
    end if;
    if feature_count_text is null
      or feature_count_text !~ '^[0-9]{1,4}$' then
      raise exception 'Số lượt dùng tính năng không hợp lệ.';
    end if;
    feature_count := least(feature_count_text::bigint, 1000);
  end loop;

  select
    sessions.created_at,
    sessions.active_seconds,
    sessions.feature_counts,
    sessions.visited_place_ids
  into
    session_created_at,
    current_active_seconds,
    current_features,
    current_places
  from vivu.visit_sessions as sessions
  where sessions.session_id = session_key
    and sessions.visitor_id = visitor_key
  for update;

  if not found then
    return false;
  end if;

  elapsed_seconds := greatest(
    0,
    floor(extract(epoch from (now() - session_created_at)))::bigint
  );
  current_active_seconds := greatest(
    current_active_seconds,
    least(active_seconds, elapsed_seconds)
  );
  merged_features := current_features;

  foreach feature_name in array allowed_features
  loop
    feature_count := coalesce((feature_counts ->> feature_name)::bigint, 0);
    existing_feature_count := coalesce((merged_features ->> feature_name)::bigint, 0);
    if feature_count > existing_feature_count then
      merged_features := jsonb_set(
        merged_features,
        array[feature_name],
        to_jsonb(least(feature_count, 1000)::bigint),
        true
      );
    end if;
  end loop;

  merged_places := current_places;
  foreach place_id in array visited_place_ids
  loop
    if place_id is null
      or place_id !~ '^[A-Za-z0-9][A-Za-z0-9/_:-]{0,119}$' then
      raise exception 'Mã địa điểm không hợp lệ.';
    end if;
    if not place_id = any(merged_places) then
      if cardinality(merged_places) >= 100 then
        raise exception 'Phiên đã đạt giới hạn số địa điểm theo dõi.';
      end if;
      merged_places := array_append(merged_places, place_id);
    end if;
  end loop;

  update vivu.visit_sessions
  set active_seconds = current_active_seconds,
      feature_counts = merged_features,
      visited_place_ids = merged_places,
      last_activity_at = now()
  where session_id = session_key
    and visitor_id = visitor_key;

  return true;
end;
$function$;

revoke all on function vivu.record_visit_activity(uuid, uuid, bigint, jsonb, text[])
  from public, anon, authenticated;
grant execute on function vivu.record_visit_activity(uuid, uuid, bigint, jsonb, text[])
  to anon, authenticated;

create or replace function vivu.admin_visit_activity(day_count integer default 30)
returns table (
  active_sessions bigint,
  total_active_seconds bigint,
  average_active_seconds numeric,
  visited_sessions bigint,
  average_visited_places numeric
)
language plpgsql
stable
security definer
set search_path = vivu, pg_temp
as $function$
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
    with sessions as (
      select active_seconds, visited_place_ids
      from vivu.visit_sessions
      where day >= first_day
    )
    select
      count(*) filter (where active_seconds > 0)::bigint,
      coalesce(sum(active_seconds), 0)::bigint,
      coalesce(avg(active_seconds) filter (where active_seconds > 0), 0)::numeric,
      count(*) filter (where cardinality(visited_place_ids) > 0)::bigint,
      coalesce(
        avg(cardinality(visited_place_ids)) filter (where cardinality(visited_place_ids) > 0),
        0
      )::numeric
    from sessions;
end;
$function$;

revoke all on function vivu.admin_visit_activity(integer)
  from public, anon, authenticated;
grant execute on function vivu.admin_visit_activity(integer) to authenticated;

create or replace function vivu.admin_visit_features(day_count integer default 30)
returns table (
  feature text,
  usage_count bigint
)
language plpgsql
stable
security definer
set search_path = vivu, pg_temp
as $function$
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
      item.key as feature,
      coalesce(sum(item.value::bigint), 0)::bigint as usage_count
    from vivu.visit_sessions as sessions
    cross join lateral jsonb_each_text(sessions.feature_counts) as item
    where sessions.day >= first_day
      and item.key = any(array['walk', 'fly', 'tour360', 'feedback', 'minimap'])
    group by item.key
    order by sum(item.value::bigint) desc, item.key;
end;
$function$;

revoke all on function vivu.admin_visit_features(integer)
  from public, anon, authenticated;
grant execute on function vivu.admin_visit_features(integer) to authenticated;

create or replace function vivu.admin_visit_places(day_count integer default 30)
returns table (
  place_id text,
  session_count bigint
)
language plpgsql
stable
security definer
set search_path = vivu, pg_temp
as $function$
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
      visited.place_id,
      count(*)::bigint as session_count
    from vivu.visit_sessions as sessions
    cross join lateral unnest(sessions.visited_place_ids) as visited(place_id)
    where sessions.day >= first_day
    group by visited.place_id
    order by count(*) desc, visited.place_id
    limit 20;
end;
$function$;

revoke all on function vivu.admin_visit_places(integer)
  from public, anon, authenticated;
grant execute on function vivu.admin_visit_places(integer) to authenticated;