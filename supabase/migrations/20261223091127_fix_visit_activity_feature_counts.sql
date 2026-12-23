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
  if feature_counts is null or jsonb_typeof(feature_counts) <> 'object' then
    raise exception 'Số liệu tính năng không hợp lệ.';
  end if;
  if (select count(*) from jsonb_object_keys(feature_counts)) > cardinality(allowed_features) then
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