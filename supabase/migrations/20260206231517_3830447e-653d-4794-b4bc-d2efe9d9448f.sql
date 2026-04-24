-- Knowledge base: knowledge_documents and knowledge_chunks tables + RLS.

-- 1) knowledge_documents
CREATE TABLE public.knowledge_documents (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  drive_file_id text NOT NULL UNIQUE,
  title text NOT NULL,
  workflow text NOT NULL,
  source_url text,
  drive_modified_time timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.knowledge_documents ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_knowledge_documents_workflow ON public.knowledge_documents (workflow);
CREATE INDEX idx_knowledge_documents_drive_modified_time ON public.knowledge_documents (drive_modified_time);

-- 2) knowledge_chunks
CREATE TABLE public.knowledge_chunks (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  document_id uuid NOT NULL REFERENCES public.knowledge_documents(id) ON DELETE CASCADE,
  workflow text NOT NULL,
  chunk_index integer NOT NULL,
  chunk_text text NOT NULL,
  doc_title text NOT NULL,
  source_url text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_id, chunk_index)
);

ALTER TABLE public.knowledge_chunks ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_knowledge_chunks_document_id ON public.knowledge_chunks (document_id);
CREATE INDEX idx_knowledge_chunks_workflow ON public.knowledge_chunks (workflow);
CREATE INDEX idx_knowledge_chunks_workflow_status ON public.knowledge_chunks (workflow, status);
