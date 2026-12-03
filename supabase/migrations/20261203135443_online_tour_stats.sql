do $$
declare
  target_schema text;
begin
  foreach target_schema in array array['public', 'vivu_dev', 'vivu_prod']
  loop
    execute format(
      $sql$
        create table if not exists %1$I.tour_sessions (
          session_id uuid primary key,
          mode text not null check (mode in ('walk', 'fly')),
          is_anonymous boolean not null default true,
          duration_seconds integer not null check (duration_seconds between 0 and 86400),
          distance_meters numeric(12, 2) not null check (distance_meters between 0 and 2000000),
          started_at timestamptz not null,
          finished_at timestamptz not null default now(),
          check (started_at <= finished_at)
        )
      $sql$,
      target_schema
    );
    execute format(
      'create index if not exists tour_sessions_finished_at_idx on %I.tour_sessions (finished_at desc)',
      target_schema
    );
    execute format(
      'create index if not exists tour_sessions_mode_idx on %I.tour_sessions (mode)',
      target_schema
    );
    execute format('alter table %I.tour_sessions enable row level security', target_schema);
    execute format(
      'revoke all on table %I.tour_sessions from public, anon, authenticated',
      target_schema
    );
    execute format(
      'grant select on table %I.tour_sessions to authenticated',
      target_schema
    );
    execute format(
      'grant insert on table %I.tour_sessions to anon, authenticated',
      target_schema
    );
    execute format(
      $sql$
        create or replace function %1$I.normalize_tour_session()
        returns trigger
        language plpgsql
        set search_path = %1$I, pg_temp
        as $function$
        begin
          new.finished_at = now();
          new.duration_seconds = greatest(0, least(new.duration_seconds, 86400));
          new.distance_meters = greatest(0, least(new.distance_meters, 2000000));
          return new;
        end;
        $function$
      $sql$,
      target_schema
    );
    execute format(
      'revoke all on function %I.normalize_tour_session() from public, anon, authenticated',
      target_schema
    );
    execute format('drop trigger if exists normalize_tour_session on %I.tour_sessions', target_schema);
    execute format(
      'create trigger normalize_tour_session before insert on %1$I.tour_sessions '
      'for each row execute function %1$I.normalize_tour_session()',
      target_schema
    );

    execute format('drop policy if exists "Tour sessions are insert-only" on %I.tour_sessions', target_schema);
    execute format(
      $sql$
        create policy "Tour sessions are insert-only"
        on %1$I.tour_sessions
        for insert
        to anon, authenticated
        with check (
          started_at <= now()
          and started_at >= now() - interval '2 days'
          and duration_seconds <= greatest(
            0,
            extract(epoch from (now() - started_at))
          ) + 5
        )
      $sql$,
      target_schema
    );
    execute format('drop policy if exists "Admins can read tour sessions" on %I.tour_sessions', target_schema);
    execute format(
      $sql$
        create policy "Admins can read tour sessions"
        on %1$I.tour_sessions
        for select
        to authenticated
        using (%1$I.is_feedback_admin())
      $sql$,
      target_schema
    );

    execute format(
      $sql$
        create or replace function %1$I.admin_tour_stats()
        returns table (
          total_sessions bigint,
          total_distance_meters numeric,
          average_duration_seconds numeric,
          average_distance_meters numeric,
          walking_sessions bigint,
          flying_sessions bigint,
          anonymous_sessions bigint
        )
        language plpgsql
        stable
        security definer
        set search_path = %1$I, pg_temp
        as $function$
        begin
          if not %1$I.is_feedback_admin() then
            raise exception 'Bạn không có quyền quản trị.';
          end if;

          return query
          select
            count(*)::bigint,
            coalesce(sum(distance_meters), 0)::numeric,
            round(coalesce(avg(duration_seconds), 0)::numeric, 1),
            round(coalesce(avg(distance_meters), 0)::numeric, 1),
            count(*) filter (where mode = 'walk')::bigint,
            count(*) filter (where mode = 'fly')::bigint,
            count(*) filter (where is_anonymous)::bigint
          from %1$I.tour_sessions;
        end;
        $function$
      $sql$,
      target_schema
    );
    execute format(
      'revoke all on function %I.admin_tour_stats() from public, anon, authenticated',
      target_schema
    );
    execute format(
      'grant execute on function %I.admin_tour_stats() to authenticated',
      target_schema
    );

    execute format(
      $sql$
        create or replace function %1$I.admin_tour_series(day_count integer default 30)
        returns table (
          day date,
          sessions bigint,
          distance_meters numeric
        )
        language plpgsql
        stable
        security definer
        set search_path = %1$I, pg_temp
        as $function$
        declare
          last_day date := timezone('Asia/Ho_Chi_Minh', now())::date;
        begin
          if not %1$I.is_feedback_admin() then
            raise exception 'Bạn không có quyền quản trị.';
          end if;
          if day_count < 1 or day_count > 366 then
            raise exception 'Số ngày phải từ 1 đến 366.';
          end if;

          return query
          select
            series.day::date,
            count(session.session_id)::bigint,
            coalesce(sum(session.distance_meters), 0)::numeric
          from generate_series(
            last_day - (day_count - 1),
            last_day,
            interval '1 day'
          ) as series(day)
          left join %1$I.tour_sessions as session
            on timezone('Asia/Ho_Chi_Minh', session.finished_at)::date = series.day::date
          group by series.day
          order by series.day;
        end;
        $function$
      $sql$,
      target_schema
    );
    execute format(
      'revoke all on function %I.admin_tour_series(integer) from public, anon, authenticated',
      target_schema
    );
    execute format(
      'grant execute on function %I.admin_tour_series(integer) to authenticated',
      target_schema
    );
  end loop;
end;
$$;