-- =============================================================================
-- Lyra RAG: Category-routed global retrieval RPC functions
-- Migration 002 — adds two new RPC functions on global_knowledge
--   1. match_global_knowledge_category   — filter by metadata->>'category'
--   2. match_global_knowledge_uncategorized — rows where category IS NULL
--
-- Run in Supabase SQL editor AFTER 001_clinic_knowledge.sql.
-- Requires global_knowledge table to exist with a metadata JSONB column.
-- =============================================================================

-- Ensure the GIN index on metadata exists for fast JSONB lookups.
-- If the index already exists on global_knowledge this is a no-op.
create index if not exists idx_global_knowledge_category
  on public.global_knowledge
  using gin (metadata jsonb_path_ops);

-- -----------------------------------------------------------------------------
-- RPC 1: similarity search within a specific True North OS category
-- Called by match_global_knowledge_by_category() in db.py
-- -----------------------------------------------------------------------------
create or replace function public.match_global_knowledge_category(
  query_embedding vector(384),
  match_count     int,
  p_category      text          -- exact match against metadata->>'category'
)
returns table (
  id         uuid,
  content    text,
  similarity double precision,
  metadata   jsonb
)
language sql
stable
as $$
  select
    g.id,
    g.content,
    (1 - (g.embedding <=> query_embedding))::double precision as similarity,
    g.metadata
  from public.global_knowledge g
  where
    g.metadata->>'category' = p_category
  order by g.embedding <=> query_embedding
  limit greatest(match_count, 1);
$$;

-- -----------------------------------------------------------------------------
-- RPC 2: similarity search for docs ingested WITHOUT a category tag
-- Ensures legacy / uncategorized global docs are reachable on any query
-- Called by match_global_knowledge_uncategorized() in db.py
-- -----------------------------------------------------------------------------
create or replace function public.match_global_knowledge_uncategorized(
  query_embedding vector(384),
  match_count     int
)
returns table (
  id         uuid,
  content    text,
  similarity double precision,
  metadata   jsonb
)
language sql
stable
as $$
  select
    g.id,
    g.content,
    (1 - (g.embedding <=> query_embedding))::double precision as similarity,
    g.metadata
  from public.global_knowledge g
  where
    g.metadata->>'category' is null
    or g.metadata->>'category' = ''
  order by g.embedding <=> query_embedding
  limit greatest(match_count, 1);
$$;

-- -----------------------------------------------------------------------------
-- Notes for the existing match_global_knowledge RPC (used in ALL fallback)
-- -----------------------------------------------------------------------------
-- The original match_global_knowledge function (no category filter) is NOT
-- dropped or modified here — it still powers the ALL-fallback path where
-- rag_retrieve_routed() calls it to search all global rows regardless of category.
-- Only the two new RPCs above are added by this migration.
