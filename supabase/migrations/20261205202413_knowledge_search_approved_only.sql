-- Nội dung chờ duyệt không được phục vụ cho @Sen ở mọi môi trường, kể cả dev.
delete from vivu.knowledge_articles where review_status <> 'approved';

drop function vivu.knowledge_search(text, extensions.vector, integer, boolean);

-- Hybrid search (full-text + semantic) merged with Reciprocal Rank Fusion.
-- query_text should already be accent-folded by the caller; words are OR-ed.
create function vivu.knowledge_search(
  query_text text,
  query_embedding extensions.vector(1536) default null,
  match_count integer default 4
)
returns table (id text, title text, body text, place_ids text[], sources jsonb, score double precision)
language sql stable security invoker set search_path = ''
as $$
  with visible as (
    select a.* from vivu.knowledge_articles a
    where a.review_status = 'approved'
  ),
  query as (
    select to_tsquery('simple', string_agg(quote_literal(lexeme), ' | ')) as q
    from unnest(tsvector_to_array(to_tsvector('simple', coalesce(query_text, '')))) as lexeme
  ),
  full_text as (
    select v.id, row_number() over (order by ts_rank_cd(v.fts, query.q) desc) as rank_ix
    from visible v, query
    where query.q is not null and v.fts operator(pg_catalog.@@) query.q
    order by rank_ix
    limit least(greatest(match_count, 1), 20) * 2
  ),
  semantic as (
    select v.id,
      row_number() over (order by v.embedding operator(extensions.<=>) query_embedding) as rank_ix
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
  order by score desc
  limit least(greatest(match_count, 1), 20);
$$;
revoke all on function vivu.knowledge_search(text, extensions.vector, integer)
  from public, anon, authenticated;
grant execute on function vivu.knowledge_search(text, extensions.vector, integer)
  to service_role;
