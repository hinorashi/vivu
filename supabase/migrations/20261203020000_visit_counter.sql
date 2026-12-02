do $$
declare
  target_schema text;
begin
  foreach target_schema in array array['public', 'vivu_dev', 'vivu_prod']
  loop
    execute format(
      $sql$
        create table if not exists %1$I.visit_daily (
          day date primary key,
          visits bigint not null default 0 check (visits >= 0),
          updated_at timestamptz not null default now()
        )
      $sql$,
      target_schema
    );
    execute format(
      $sql$
        create table if not exists %1$I.visit_visitors (
          visitor_id uuid primary key,
          first_seen_at timestamptz not null default now()
        )
      $sql$,
      target_schema
    );
    execute format(
      $sql$
        create table if not exists %1$I.visit_sessions (
          session_id uuid primary key,
          visitor_id uuid not null,
          day date not null,
          created_at timestamptz not null default now()
        )
      $sql$,
      target_schema
    );
    execute format(
      $sql$
        create table if not exists %1$I.visit_totals (
          id smallint primary key check (id = 1),
          total_visits bigint not null default 0 check (total_visits >= 0),
          unique_visitors bigint not null default 0 check (unique_visitors >= 0),
          updated_at timestamptz not null default now()
        )
      $sql$,
      target_schema
    );
    execute format(
      'insert into %I.visit_totals (id) values (1) on conflict (id) do nothing',
      target_schema
    );
    execute format('alter table %I.visit_daily enable row level security', target_schema);
    execute format('alter table %I.visit_visitors enable row level security', target_schema);
    execute format('alter table %I.visit_sessions enable row level security', target_schema);
    execute format('alter table %I.visit_totals enable row level security', target_schema);
    execute format('revoke all on table %I.visit_daily from public, anon, authenticated', target_schema);
    execute format('revoke all on table %I.visit_visitors from public, anon, authenticated', target_schema);
    execute format('revoke all on table %I.visit_sessions from public, anon, authenticated', target_schema);
    execute format('revoke all on table %I.visit_totals from public, anon, authenticated', target_schema);

    execute format(
      $sql$
        create or replace function %1$I.record_visit(visitor_key uuid, session_key uuid)
        returns table (
          today_visits bigint,
          total_visits bigint,
          unique_visitors bigint
        )
        language plpgsql
        security definer
        set search_path = %1$I, pg_temp
        as $function$
        declare
          current_day date := timezone('Asia/Ho_Chi_Minh', now())::date;
          new_session integer;
          new_visitor integer;
        begin
          if visitor_key is null or session_key is null then
            raise exception 'Thiếu mã khách hoặc mã phiên.';
          end if;

          insert into %1$I.visit_sessions (session_id, visitor_id, day)
          values (session_key, visitor_key, current_day)
          on conflict (session_id) do nothing;
          get diagnostics new_session = row_count;

          if new_session = 1 then
            insert into %1$I.visit_visitors (visitor_id)
            values (visitor_key)
            on conflict (visitor_id) do nothing;
            get diagnostics new_visitor = row_count;

            insert into %1$I.visit_daily (day, visits)
            values (current_day, 1)
            on conflict (day) do update
              set visits = %1$I.visit_daily.visits + 1,
                  updated_at = now();

            insert into %1$I.visit_totals (id, total_visits, unique_visitors)
            values (1, 1, new_visitor)
            on conflict (id) do update
              set total_visits = %1$I.visit_totals.total_visits + 1,
                  unique_visitors = %1$I.visit_totals.unique_visitors + excluded.unique_visitors,
                  updated_at = now();
          end if;

          return query
            select
              coalesce((
                select daily.visits
                from %1$I.visit_daily as daily
                where daily.day = current_day
              ), 0)::bigint,
              coalesce((
                select totals.total_visits
                from %1$I.visit_totals as totals
                where totals.id = 1
              ), 0)::bigint,
              coalesce((
                select totals.unique_visitors
                from %1$I.visit_totals as totals
                where totals.id = 1
              ), 0)::bigint;
        end;
        $function$
      $sql$,
      target_schema
    );
    execute format(
      'revoke all on function %1$I.record_visit(uuid, uuid) from public, anon, authenticated',
      target_schema
    );
    execute format(
      'grant execute on function %1$I.record_visit(uuid, uuid) to anon, authenticated',
      target_schema
    );

    execute format(
      $sql$
        create or replace function %1$I.visit_stats()
        returns table (
          today_visits bigint,
          total_visits bigint,
          unique_visitors bigint
        )
        language sql
        stable
        security definer
        set search_path = %1$I, pg_temp
        as $function$
          select
            coalesce((
              select daily.visits
              from %1$I.visit_daily as daily
              where daily.day = timezone('Asia/Ho_Chi_Minh', now())::date
            ), 0)::bigint,
            coalesce((
              select totals.total_visits
              from %1$I.visit_totals as totals
              where totals.id = 1
            ), 0)::bigint,
            coalesce((
              select totals.unique_visitors
              from %1$I.visit_totals as totals
              where totals.id = 1
            ), 0)::bigint
        $function$
      $sql$,
      target_schema
    );
    execute format(
      'revoke all on function %1$I.visit_stats() from public, anon, authenticated',
      target_schema
    );
    execute format(
      'grant execute on function %1$I.visit_stats() to anon, authenticated',
      target_schema
    );

    execute format(
      $sql$
        create or replace function %1$I.admin_visit_series(day_count integer default 30)
        returns table (
          day date,
          visits bigint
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
              coalesce(daily.visits, 0)::bigint
            from generate_series(
              last_day - (day_count - 1),
              last_day,
              interval '1 day'
            ) as series(day)
            left join %1$I.visit_daily as daily on daily.day = series.day::date
            order by series.day;
        end;
        $function$
      $sql$,
      target_schema
    );
    execute format(
      'revoke all on function %1$I.admin_visit_series(integer) from public, anon, authenticated',
      target_schema
    );
    execute format(
      'grant execute on function %1$I.admin_visit_series(integer) to authenticated',
      target_schema
    );
  end loop;
end;
$$;
