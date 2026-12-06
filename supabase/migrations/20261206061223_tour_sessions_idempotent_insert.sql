-- Ghi hành trình idempotent mà vẫn giữ tour_sessions insert-only.
-- ON CONFLICT cần SELECT trên session_id và bị RLS kiểm thêm policy SELECT, nên
-- hàm dùng INSERT thường với quyền người gọi rồi coi trùng khóa là đã lưu.
create or replace function vivu.record_tour_session(session jsonb)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into vivu.tour_sessions (
    session_id, user_id, visitor_id, traveler_name, claim_key, is_anonymous,
    mode, duration_seconds, distance_meters, started_at
  ) values (
    (session->>'session_id')::uuid,
    (session->>'user_id')::uuid,
    (session->>'visitor_id')::uuid,
    session->>'traveler_name',
    (session->>'claim_key')::uuid,
    coalesce((session->>'is_anonymous')::boolean, true),
    session->>'mode',
    (session->>'duration_seconds')::integer,
    (session->>'distance_meters')::numeric,
    (session->>'started_at')::timestamptz
  );
  return true;
exception
  when unique_violation then
    return false;
end;
$$;

revoke all on function vivu.record_tour_session(jsonb) from public, anon, authenticated;
grant execute on function vivu.record_tour_session(jsonb) to anon, authenticated;