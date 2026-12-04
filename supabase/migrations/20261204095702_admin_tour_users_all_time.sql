create or replace function vivu.admin_tour_users(day_count integer default null)
returns table (
  participant_id text,
  user_id uuid,
  visitor_id uuid,
  display_name text,
  email text,
  is_authenticated boolean,
  total_sessions bigint,
  total_duration_seconds numeric,
  total_distance_meters numeric,
  walking_sessions bigint,
  flying_sessions bigint,
  anonymous_sessions bigint,
  last_seen_at timestamptz
)
language plpgsql
stable
security definer
set search_path = vivu, pg_temp
as $function$
begin
  if not vivu.is_feedback_admin() then
    raise exception 'Bạn không có quyền quản trị.';
  end if;
  if day_count is not null and (day_count < 1 or day_count > 366) then
    raise exception 'Số ngày phải từ 1 đến 366, hoặc để trống để lấy trọn đời.';
  end if;

  return query
  select
    case
      when grouped.user_id is not null then grouped.user_id::text
      when grouped.visitor_id is not null then grouped.visitor_id::text
      else 'legacy:' || grouped.session_id::text
    end as participant_id,
    grouped.user_id,
    grouped.visitor_id,
    case
      when grouped.user_id is not null then coalesce(grouped.profile_name, 'Người dùng Vi Vu')
      else grouped.latest_traveler_name
    end as display_name,
    grouped.email::text,
    grouped.user_id is not null as is_authenticated,
    grouped.total_sessions,
    grouped.total_duration_seconds,
    grouped.total_distance_meters,
    grouped.walking_sessions,
    grouped.flying_sessions,
    grouped.anonymous_sessions,
    grouped.last_seen_at
  from (
    select
      tour.user_id,
      case when tour.user_id is null then tour.visitor_id end as visitor_id,
      case when tour.user_id is null and tour.visitor_id is null then tour.session_id end as session_id,
      profile.display_name as profile_name,
      auth_user.email,
      (array_agg(tour.traveler_name order by tour.finished_at desc))[1] as latest_traveler_name,
      count(*)::bigint as total_sessions,
      sum(tour.duration_seconds)::numeric as total_duration_seconds,
      sum(tour.distance_meters)::numeric as total_distance_meters,
      count(*) filter (where tour.mode = 'walk')::bigint as walking_sessions,
      count(*) filter (where tour.mode = 'fly')::bigint as flying_sessions,
      count(*) filter (where tour.is_anonymous)::bigint as anonymous_sessions,
      max(tour.finished_at) as last_seen_at
    from vivu.tour_sessions as tour
    left join vivu.profiles as profile on profile.id = tour.user_id
    left join auth.users as auth_user on auth_user.id = tour.user_id
    where day_count is null
      or tour.finished_at >= now() - make_interval(days => day_count)
    group by
      tour.user_id,
      case when tour.user_id is null then tour.visitor_id end,
      case when tour.user_id is null and tour.visitor_id is null then tour.session_id end,
      profile.display_name,
      auth_user.email
  ) as grouped
  order by grouped.total_distance_meters desc, grouped.last_seen_at desc;
end;
$function$;

revoke all on function vivu.admin_tour_users(integer) from public, anon, authenticated;
grant execute on function vivu.admin_tour_users(integer) to authenticated;