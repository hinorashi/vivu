-- Ghi chú của ban quản trị được chèn vào chỉ dẫn chung của @Sen (có hiệu lực ngay ở câu hỏi kế tiếp),
-- và RPC xử lý nhiều câu hỏi trong hàng chờ cùng lúc, kèm một ghi chú tùy chọn.
create table vivu.knowledge_bot_notes (
  id bigint generated always as identity primary key,
  body text not null check (body = btrim(body) and char_length(body) between 1 and 1000),
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create index knowledge_bot_notes_created_idx on vivu.knowledge_bot_notes (created_at desc);

alter table vivu.knowledge_bot_notes enable row level security;
revoke all on vivu.knowledge_bot_notes from public, anon, authenticated;
grant select on vivu.knowledge_bot_notes to service_role;
grant select, delete on vivu.knowledge_bot_notes to authenticated;
-- Only the body is writable; created_by/created_at always come from the server.
grant insert (body) on vivu.knowledge_bot_notes to authenticated;
grant usage, select on sequence vivu.knowledge_bot_notes_id_seq to authenticated;

create policy "Admins read Sen notes"
on vivu.knowledge_bot_notes for select
to authenticated
using ((select vivu.is_feedback_admin()));

create policy "Admins add Sen notes"
on vivu.knowledge_bot_notes for insert
to authenticated
with check ((select vivu.is_feedback_admin()) and created_by = (select auth.uid()));

create policy "Admins delete Sen notes"
on vivu.knowledge_bot_notes for delete
to authenticated
using ((select vivu.is_feedback_admin()));

alter table vivu.knowledge_bot_misses
  add column resolved_note_id bigint references vivu.knowledge_bot_notes on delete set null;
grant update (resolved_note_id) on vivu.knowledge_bot_misses to authenticated;

create or replace function private.knowledge_bot_miss_stamp()
returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  if new.resolved_at is null then
    new.resolved_by := null;
    new.resolved_note_id := null;
  elsif old.resolved_at is null then
    new.resolved_at := now();
    new.resolved_by := (select auth.uid());
  else
    new.resolved_at := old.resolved_at;
    new.resolved_by := old.resolved_by;
    new.resolved_note_id := old.resolved_note_id;
  end if;
  return new;
end;
$$;

-- Security invoker: RLS on both tables still decides; non-admins resolve nothing and cannot add notes.
create function vivu.resolve_bot_misses(miss_ids bigint[], note_body text default null)
returns table (resolved_count integer, note_id bigint)
language plpgsql security invoker set search_path = ''
as $$
declare
  note text := nullif(btrim(coalesce(note_body, '')), '');
  new_note bigint;
  changed integer := 0;
begin
  if not (select vivu.is_feedback_admin()) then
    raise exception 'Chỉ admin mới xử lý được câu hỏi của Sen.' using errcode = '42501';
  end if;
  if coalesce(cardinality(miss_ids), 0) > 200 then
    raise exception 'Mỗi lần xử lý tối đa 200 câu hỏi.' using errcode = '22023';
  end if;
  if coalesce(cardinality(miss_ids), 0) = 0 and note is null then
    raise exception 'Chọn câu hỏi hoặc nhập ghi chú.' using errcode = '22023';
  end if;
  if note is not null then
    insert into vivu.knowledge_bot_notes (body) values (note) returning id into new_note;
  end if;
  if coalesce(cardinality(miss_ids), 0) > 0 then
    update vivu.knowledge_bot_misses
    set resolved_at = now(), resolved_note_id = new_note
    where id = any (miss_ids) and resolved_at is null;
    get diagnostics changed = row_count;
  end if;
  return query select changed, new_note;
end;
$$;
revoke all on function vivu.resolve_bot_misses(bigint[], text) from public, anon;
grant execute on function vivu.resolve_bot_misses(bigint[], text) to authenticated;
