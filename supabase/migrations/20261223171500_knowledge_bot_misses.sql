-- Câu hỏi @Sen chưa có tư liệu đã duyệt để trả lời: hàng chờ để admin bổ sung bài.
-- Không lưu user_id hay tên; chat-bot tự xóa bản ghi quá 90 ngày.
create table vivu.knowledge_bot_misses (
  id bigint generated always as identity primary key,
  question text not null check (char_length(question) between 1 and 1000),
  place_id text check (place_id is null or char_length(place_id) <= 80),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users on delete set null
);
create index knowledge_bot_misses_open_idx
  on vivu.knowledge_bot_misses (created_at desc) where resolved_at is null;
create index knowledge_bot_misses_created_idx on vivu.knowledge_bot_misses (created_at);

-- Admins only toggle resolved_at; the server stamps the time and reviewer.
create function private.knowledge_bot_miss_stamp()
returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  if new.resolved_at is null then
    new.resolved_by := null;
  elsif old.resolved_at is null then
    new.resolved_at := now();
    new.resolved_by := (select auth.uid());
  else
    new.resolved_at := old.resolved_at;
    new.resolved_by := old.resolved_by;
  end if;
  return new;
end;
$$;
create trigger knowledge_bot_misses_stamp
before update on vivu.knowledge_bot_misses
for each row execute function private.knowledge_bot_miss_stamp();

alter table vivu.knowledge_bot_misses enable row level security;
revoke all on vivu.knowledge_bot_misses from public, anon, authenticated;
grant select, insert, delete on vivu.knowledge_bot_misses to service_role;
grant usage, select on sequence vivu.knowledge_bot_misses_id_seq to service_role;
grant select on vivu.knowledge_bot_misses to authenticated;
grant update (resolved_at) on vivu.knowledge_bot_misses to authenticated;

create policy "Admins read Sen misses"
on vivu.knowledge_bot_misses for select
to authenticated
using ((select vivu.is_feedback_admin()));

create policy "Admins resolve Sen misses"
on vivu.knowledge_bot_misses for update
to authenticated
using ((select vivu.is_feedback_admin()))
with check ((select vivu.is_feedback_admin()));
