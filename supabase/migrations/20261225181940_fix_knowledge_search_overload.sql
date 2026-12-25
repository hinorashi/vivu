-- The legacy 3-argument overload overlaps the 4-argument function because
-- include_pending has a default. Keep only the local-fact-aware definition.
drop function if exists vivu.knowledge_search(
  text,
  extensions.vector,
  integer
);