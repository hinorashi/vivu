create or replace function vivu.my_tour_metrics()
returns table (
  total_sessions bigint,
  total_duration_seconds numeric,
  total_distance_meters numeric,
  walking_sessions bigint,
  flying_sessions bigint,
  anonymous_sessions bigint,
  first_seen_at timestamptz,
  last_seen_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  caller_id uuid := (select auth.uid());
begin
  if caller_id is null then
    raise exception 'Bạn cần đăng nhập để xem tổng hành trình.';
  end if;

  return query
  select
    count(*)::bigint as total_sessions,
    coalesce(sum(tour.duration_seconds), 0)::numeric as total_duration_seconds,
    coalesce(sum(tour.distance_meters), 0)::numeric as total_distance_meters,
    count(*) filter (where tour.mode = 'walk')::bigint as walking_sessions,
    count(*) filter (where tour.mode = 'fly')::bigint as flying_sessions,
    count(*) filter (where tour.is_anonymous)::bigint as anonymous_sessions,
    min(tour.finished_at) as first_seen_at,
    max(tour.finished_at) as last_seen_at
  from vivu.tour_sessions as tour
  where tour.user_id = caller_id;
end;
$function$;

revoke all on function vivu.my_tour_metrics() from public, anon, authenticated;
grant execute on function vivu.my_tour_metrics() to authenticated;