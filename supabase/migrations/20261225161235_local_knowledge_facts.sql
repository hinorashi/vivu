-- Câu thông tin bản địa do admin nhập trực tiếp cho @Sen. Không phải bản nháp công khai
-- nên không đi qua luồng duyệt bài/quiz; RLS chỉ cho quản trị viên CRUD.
create table vivu.knowledge_local_facts (
  id bigint generated always as identity primary key,
  body text not null check (
    body = btrim(body)
    and char_length(body) between 5 and 500
    and body !~ '[\r\n]'
  ),
  search_text text not null,
  fts tsvector generated always as (to_tsvector('simple', search_text)) stored,
  embedding extensions.vector(1536),
  content_hash text not null,
  created_by uuid default auth.uid() references auth.users on delete set null,
  updated_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index knowledge_local_facts_fts_idx on vivu.knowledge_local_facts using gin (fts);
create index knowledge_local_facts_created_idx on vivu.knowledge_local_facts (created_at desc);

create function private.knowledge_local_fact_stamp()
returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  new.body := btrim(new.body);
  if new.body ~ '[\r\n]' then
    raise exception 'Mỗi lần thêm chỉ ghi một câu bản địa, không xuống dòng.' using errcode = '23514';
  end if;
  new.search_text := concat_ws(' ', new.body,
    btrim(regexp_replace(
      lower(extensions.unaccent('extensions.unaccent'::regdictionary, new.body)),
      '[^a-z0-9]+', ' ', 'g'
    )));
  new.content_hash := encode(sha256(convert_to(new.body, 'UTF8')), 'hex');
  if tg_op = 'UPDATE' then
    if new.content_hash is distinct from old.content_hash then
      new.updated_at := now();
      new.updated_by := (select auth.uid());
      new.embedding := null;
    else
      new.updated_at := old.updated_at;
      new.updated_by := old.updated_by;
    end if;
  end if;
  return new;
end;
$$;
create trigger knowledge_local_facts_stamp
before insert or update on vivu.knowledge_local_facts
for each row execute function private.knowledge_local_fact_stamp();

alter table vivu.knowledge_local_facts enable row level security;
revoke all on vivu.knowledge_local_facts from public, anon, authenticated;
grant select on vivu.knowledge_local_facts to service_role;
grant insert, update, delete on vivu.knowledge_local_facts to service_role;
grant select, delete on vivu.knowledge_local_facts to authenticated;
grant insert (body) on vivu.knowledge_local_facts to authenticated;
grant update (body) on vivu.knowledge_local_facts to authenticated;
revoke all on sequence vivu.knowledge_local_facts_id_seq from public, anon, authenticated;
grant usage, select on sequence vivu.knowledge_local_facts_id_seq to service_role;
grant usage, select on sequence vivu.knowledge_local_facts_id_seq to authenticated;

create policy "Admins read local knowledge facts"
on vivu.knowledge_local_facts for select
to authenticated
using ((select vivu.is_feedback_admin()));

create policy "Admins add local knowledge facts"
on vivu.knowledge_local_facts for insert
to authenticated
with check ((select vivu.is_feedback_admin()) and created_by = (select auth.uid()));

create policy "Admins update local knowledge facts"
on vivu.knowledge_local_facts for update
to authenticated
using ((select vivu.is_feedback_admin()))
with check ((select vivu.is_feedback_admin()));

create policy "Admins delete local knowledge facts"
on vivu.knowledge_local_facts for delete
to authenticated
using ((select vivu.is_feedback_admin()));

create or replace function vivu.knowledge_search(
  query_text text,
  query_embedding extensions.vector(1536) default null,
  match_count integer default 4,
  include_pending boolean default false
)
returns table (id text, title text, body text, place_ids text[], sources jsonb, score double precision)
language sql stable security invoker set search_path = ''
as $$
  with visible as (
    select a.id, a.title, a.body, a.place_ids, a.sources, a.fts, a.embedding
    from vivu.knowledge_articles a
    where a.review_status = 'approved'
      or (include_pending and a.review_status = 'pending')
    union all
    select 'local:' || f.id::text, 'Thông tin bản địa',
      f.body, '{}'::text[], '[]'::jsonb, f.fts, f.embedding
    from vivu.knowledge_local_facts f
  ),
  query as (
    select to_tsquery('simple', string_agg(quote_literal(lexeme), ' | ')) as q
    from unnest(tsvector_to_array(to_tsvector('simple', coalesce(query_text, '')))) as lexeme
  ),
  full_text as (
    select v.id, row_number() over (order by ts_rank_cd(v.fts, query.q) desc, v.id) as rank_ix
    from visible v, query
    where query.q is not null and v.fts operator(pg_catalog.@@) query.q
    order by rank_ix
    limit least(greatest(match_count, 1), 20) * 2
  ),
  semantic as (
    select v.id,
      row_number() over (order by v.embedding operator(extensions.<=>) query_embedding, v.id) as rank_ix
    from visible v
    where query_embedding is not null and v.embedding is not null
    order by rank_ix
    limit least(greatest(match_count, 1), 20) * 2
  )
  select v.id, v.title, v.body, v.place_ids, v.sources,
    (coalesce(1.0 / (50 + ft.rank_ix), 0.0) + coalesce(1.0 / (50 + s.rank_ix), 0.0))::double precision as score
  from full_text ft
  full outer join semantic s on s.id = ft.id
  join visible v on v.id = coalesce(ft.id, s.id)
  order by score desc, v.id
  limit least(greatest(match_count, 1), 20);
$$;
revoke all on function vivu.knowledge_search(text, extensions.vector, integer, boolean)
  from public, anon, authenticated;
grant execute on function vivu.knowledge_search(text, extensions.vector, integer, boolean)
  to service_role;