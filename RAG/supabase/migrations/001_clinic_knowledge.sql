-- =============================================================================
-- Lyra RAG: clinic_knowledge table + pgvector RPC match_clinic_knowledge
-- Run in Supabase SQL editor after enabling the vector extension (or use below).
-- Dimension 384 must match sentence-transformers/all-MiniLM-L6-v2 and Python code.
-- =============================================================================

-- pgvector: vector type and <=> cosine distance operator
create extension if not exists vector;

-- One table for all layers; "global" rows are identified by clinic_id IS NULL.
create table if not exists public.clinic_knowledge (
  id uuid primary key default gen_random_uuid(),
  text text not null,
  embedding vector(384) not null,
  clinic_id uuid,
  source_type text not null check (source_type in ('global', 'plan', 'case_doc')),
  source_id text not null,
  chat_id uuid,
  created_at timestamptz not null default now()
);

-- Approximate nearest neighbor by cosine distance (good for normalized embeddings)
create index if not exists idx_clinic_knowledge_embedding
  on public.clinic_knowledge
  using hnsw (embedding vector_cosine_ops);

-- Speeds up metadata filters combined with source_type
create index if not exists idx_clinic_knowledge_filters
  on public.clinic_knowledge (source_type, clinic_id, chat_id);

-- -----------------------------------------------------------------------------
-- RPC: vector search with mandatory tenant filters (no cross-clinic / cross-chat leak)
-- Call from Python: supabase.rpc('match_clinic_knowledge', {...})
-- -----------------------------------------------------------------------------
create or replace function public.match_clinic_knowledge(
  query_embedding vector(384),
  p_source_type text,
  p_clinic_id uuid,
  p_chat_id uuid,
  match_count int
)
returns table (
  id uuid,
  chunk_text text,
  similarity double precision,
  clinic_id uuid,
  source_type text,
  source_id text,
  chat_id uuid,
  created_at timestamptz
)
language sql
stable
as $$
  select
    c.id,
    c.text as chunk_text,
    -- Cosine distance <=> ; convert to similarity-like score in [0,1] range
    (1 - (c.embedding <=> query_embedding))::double precision as similarity,
    c.clinic_id,
    c.source_type,
    c.source_id,
    c.chat_id,
    c.created_at
  from public.clinic_knowledge c
  where
    c.source_type = p_source_type
    and (
      -- Global corpus: only rows with no clinic
      p_source_type = 'global'
        and c.clinic_id is null
      -- Plan: scoped to one clinic
      or p_source_type = 'plan'
        and c.clinic_id is not null
        and c.clinic_id = p_clinic_id
      -- Case-doc: scoped to clinic + chat
      or p_source_type = 'case_doc'
        and c.clinic_id is not null
        and c.clinic_id = p_clinic_id
        and c.chat_id is not null
        and c.chat_id = p_chat_id
    )
  order by c.embedding <=> query_embedding
  limit greatest(match_count, 1);
$$;
