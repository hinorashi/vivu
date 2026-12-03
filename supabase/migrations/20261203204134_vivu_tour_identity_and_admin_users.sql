alter table vivu.tour_sessions
  add column if not exists user_id uuid references auth.users(id) on delete set null,
  add column if not exists visitor_id uuid,
  add column if not exists traveler_name text not null default 'Du khách Làng Sen',
  add column if not exists claim_key uuid;

alter table vivu.tour_sessions
  drop constraint if exists tour_sessions_traveler_name_length;
alter table vivu.tour_sessions
  add constraint tour_sessions_traveler_name_length
  check (char_length(btrim(traveler_name)) between 1 and 36);

create index if not exists tour_sessions_user_finished_at_idx
  on vivu.tour_sessions (user_id, finished_at desc)
  where user_id is not null;
create index if not exists tour_sessions_visitor_finished_at_idx
  on vivu.tour_sessions (visitor_id, finished_at desc)
  where visitor_id is not null;

create or replace function vivu.normalize_tour_session()
returns trigger
language plpgsql
set search_path = vivu, pg_temp
as $function$
begin
  new.finished_at = now();
  new.user_id = (select auth.uid());
  new.traveler_name = left(btrim(coalesce(new.traveler_name, '')), 36);
  if new.traveler_name = '' then
    new.traveler_name = 'Du khách Làng Sen';
  end if;
  new.visitor_id = coalesce(new.visitor_id, gen_random_uuid());
  new.claim_key = coalesce(new.claim_key, gen_random_uuid());
  new.duration_seconds = greatest(0, least(new.duration_seconds, 86400));
  new.distance_meters = greatest(0, least(new.distance_meters, 2000000));
  return new;
end;
$function$;

revoke all on function vivu.normalize_tour_session() from public, anon, authenticated;

create or replace function vivu.claim_tour_session(
  target_session_id uuid,
  target_claim_key uuid
)
returns boolean
language plpgsql
security definer
set search_path = vivu, pg_temp
as $function$
declare
  claimed integer;
begin
  if (select auth.uid()) is null then
    raise exception 'Bạn cần đăng nhập để nhận hành trình.';
  end if;

  update vivu.tour_sessions
  set user_id = (select auth.uid()),
      is_anonymous = false
  where session_id = target_session_id
    and claim_key = target_claim_key
    and user_id is null
    and started_at >= now() - interval '2 days';

  get diagnostics claimed = row_count;
  return claimed > 0;
end;
$function$;

revoke all on function vivu.claim_tour_session(uuid, uuid) from public, anon, authenticated;
grant execute on function vivu.claim_tour_session(uuid, uuid) to authenticated;

create or replace function vivu.admin_tour_users(day_count integer default 30)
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
  if day_count < 1 or day_count > 366 then
    raise exception 'Số ngày phải từ 1 đến 366.';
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
    grouped.email,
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
    where tour.finished_at >= now() - make_interval(days => day_count)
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