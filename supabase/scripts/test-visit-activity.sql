begin;

insert into vivu.visit_sessions (session_id, visitor_id, day, created_at)
values (
  'fc000000-0000-4000-8000-000000000022',
  'fc000000-0000-4000-8000-000000000021',
  current_date,
  now() - interval '30 seconds'
);

set local role anon;
do $$
declare
  visitor_key constant uuid := 'fc000000-0000-4000-8000-000000000021';
  session_key constant uuid := 'fc000000-0000-4000-8000-000000000022';
  invalid_counts jsonb;
begin
  if vivu.record_visit_activity(visitor_key, session_key, 0) is distinct from true then
    raise exception 'Không ghi được hoạt động với object rỗng.';
  end if;
  if vivu.record_visit_activity(
    visitor_key, session_key, 12,
    '{"walk":2,"fly":1,"tour360":1,"feedback":1,"minimap":1}',
    array['house:1']
  ) is distinct from true then
    raise exception 'Không ghi được hoạt động với đủ năm tính năng.';
  end if;

  foreach invalid_counts in array array[
    null::jsonb,
    '[]'::jsonb,
    '{"walk":2,"fly":1,"tour360":1,"feedback":1,"minimap":1,"other":1}'::jsonb
  ] loop
    begin
      perform vivu.record_visit_activity(visitor_key, session_key, 15, invalid_counts);
      raise exception 'RPC đã chấp nhận số liệu không hợp lệ.';
    exception when raise_exception then
      if sqlerrm <> 'Số liệu tính năng không hợp lệ.' then
        raise;
      end if;
    end;
  end loop;
end;
$$;
reset role;

do $$
begin
  if not exists (
    select 1
    from vivu.visit_sessions
    where session_id = 'fc000000-0000-4000-8000-000000000022'
      and active_seconds = 12
      and feature_counts = '{"walk":2,"fly":1,"tour360":1,"feedback":1,"minimap":1}'::jsonb
      and visited_place_ids = array['house:1']
  ) then
    raise exception 'Snapshot hoạt động không được lưu đúng.';
  end if;
end;
$$;

rollback;
