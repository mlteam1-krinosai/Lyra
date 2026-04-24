# Full system guide — Lyra modular RAG

This document explains **how the entire project works**: architecture, database, every Python module, the HTTP API, and how they connect. Use it together with the source files (paths and line ranges are cited so you can jump there).

---

## 1. What this system does (mental model)

You have **one vector table** in Postgres (`clinic_knowledge`). Each row is a **text chunk** plus a **384-dimensional embedding** and **metadata** that encodes *which layer* the chunk belongs to:

| Layer | `source_type` | `clinic_id` | `chat_id` | Meaning |
|-------|----------------|-------------|-----------|---------|
| **Global** | `global` | `NULL` | `NULL` | Shared across all clinics (e.g. org-wide policy PDFs). |
| **Plan** | `plan` | set (UUID) | `NULL` | One clinic’s insurance/plan documents. |
| **Case-doc** | `case_doc` | set (UUID) | set (UUID) | One **chat**’s case attachments; never mixed with other chats. |

**Retrieval** embeds the user question, runs **similarity search** separately per layer (with **strict SQL filters** so tenants never leak), then **merges** results in priority: **case_doc → plan → global**, deduplicates by text, and caps at **k** chunks.

**Chat** runs that retrieval, builds a **grounded prompt**, calls **Groq** (LLaMA-class), then formats **answer + sources**. If nothing was retrieved, the answer is forced to a fixed “unknown” phrase so the model cannot invent facts.

**FastAPI** exposes HTTP endpoints that call the same Python functions; ingest routes accept **uploaded PDFs**, save them to a **temp folder**, call the same ingest logic as a local folder path.

---

## 2. High-level architecture

```mermaid
flowchart TB
    subgraph http [HTTP - main.py]
        IG["POST /ingest/global"]
        IP["POST /ingest/plan"]
        IC["POST /ingest/case-doc"]
        R["POST /rag/retrieve"]
        C["POST /ai/chat"]
    end

    subgraph core [rag_system package]
        ING[ingest.py]
        RET[retriever.py]
        DB[db.py]
        GR[graph.py]
        LLM[llm.py]
        PDF[utils/pdf_loader.py]
        CH[utils/chunker.py]
        EM[utils/embeddings.py]
    end

    subgraph external [External services]
        SB[(Supabase Postgres + pgvector)]
        GQ[Groq API]
        HF[Hugging Face model cache]
    end

    IG --> ING
    IP --> ING
    IC --> ING
    R --> RET
    C --> ING
    C --> GR

    ING --> PDF
    ING --> CH
    ING --> EM
    ING --> DB
    RET --> EM
    RET --> DB
    GR --> RET
    GR --> LLM
    LLM --> GQ
    DB --> SB
    EM --> HF
```

---

## 3. Database layer (`supabase/migrations/001_clinic_knowledge.sql`)

### 3.1 Extension and table

- **`create extension if not exists vector`** — enables **pgvector** so columns can be `vector(384)` and operators like `<=>` (cosine distance) work.
- **Table `clinic_knowledge`** (lines 5–14):
  - **`id`**: UUID primary key.
  - **`text`**: the chunk string stored for display and prompting (not re-fetched from PDF at query time).
  - **`embedding`**: `vector(384)` — must match the embedding model output size.
  - **`clinic_id` / `chat_id`**: nullable UUIDs; **global** rows use `clinic_id IS NULL`.
  - **`source_type`**: constrained to `'global' | 'plan' | 'case_doc'`.
  - **`source_id`**: filename or logical id (e.g. `000_policy.pdf`).
  - **`created_at`**: timestamp.

### 3.2 Indexes

- **HNSW index** on `embedding` with `vector_cosine_ops` (lines 17–19): speeds up nearest-neighbor search by cosine distance.
- **B-tree index** on `(source_type, clinic_id, chat_id)` (lines 21–22): helps filters; similarity still uses the vector index.

### 3.3 RPC `match_clinic_knowledge` (lines 25–71)

This function is the **security and correctness core**: every similarity query is **scoped** by `p_source_type` and the right IDs.

**Parameters:**

- `query_embedding`: same dimension as stored vectors (384).
- `p_source_type`: `'global'`, `'plan'`, or `'case_doc'`.
- `p_clinic_id` / `p_chat_id`: UUIDs or NULL depending on layer (Python passes `null` for global plan/chat when not used).

**Logic (lines 55–68):**

- Always filter `c.source_type = p_source_type`.
- Then **exactly one** branch must match:
  - **global**: `clinic_id IS NULL` (global rows are stored that way).
  - **plan**: `clinic_id = p_clinic_id` (and implicitly non-null in data).
  - **case_doc**: `clinic_id` and `chat_id` both match — so **another chat’s case-doc never appears**.

**Ordering:** `order by c.embedding <=> query_embedding` — **cosine distance** (pgvector `<=>` for cosine ops). **Smaller distance = more similar.**

**Similarity score in SELECT (line 48):** `(1 - (c.embedding <=> query_embedding))` — maps distance to a **similarity-like** number for API metadata (higher = closer).

**Limit:** `greatest(match_count, 1)` — at least one row attempted (may return fewer if table is empty).

---

## 4. Supabase client (`rag_system/db.py`)

| Lines | Role |
|-------|------|
| 12 | `load_dotenv()` so `SUPABASE_*` can live in `.env`. |
| 14–15 | `EMBEDDING_DIMENSION = 384` — must match SQL `vector(384)` and the model. |
| 18–25 | **`get_supabase_client()`**: reads `SUPABASE_URL` and **`SUPABASE_SERVICE_KEY`** (service role, not anon), returns Supabase Python client. |
| 28–33 | **`_as_uuid`**: normalizes `UUID` objects or strings to `str` for JSON; `None` stays `None` for RPC. |
| 36–50 | **`insert_knowledge_rows`**: batches inserts (50 rows) into `clinic_knowledge`. Each dict must match PostgREST column names (`text`, `embedding`, …). |
| 53–81 | **`match_clinic_knowledge`**: validates embedding length, builds RPC payload (parameter names must match SQL function), calls `client.rpc("match_clinic_knowledge", payload)`, returns list of rows or `[]`. |

**Why service role:** server-side inserts and RPC need privileges; anon key is subject to RLS and is wrong for this backend pattern.

---

## 5. PDF loading and chunking

### 5.1 `rag_system/utils/pdf_loader.py`

| Function | Behavior |
|----------|----------|
| **`load_pdf_text`** (lines 10–22) | Opens PDF with **pypdf** `PdfReader`, concatenates each page’s `extract_text()`, joins with double newlines. Empty pages skipped. |
| **`list_pdfs`** (lines 25–30) | Lists **non-recursive** `*.pdf` in a directory, sorted — ingest only sees files directly in that folder. |

### 5.2 `rag_system/utils/chunker.py`

| Lines | Behavior |
|-------|----------|
| 8–13 | **`chunk_text`**: default **~500 tokens** per chunk, **50 token overlap**, using **tiktoken** `cl100k_base` encoding. |
| 18–19 | Empty / whitespace-only text → `[]`. |
| 26–27 | If overlap ≥ max_tokens, overlap is reduced so chunks still advance. |
| 29–42 | Sliding window: `step = max_tokens - overlap_tokens`, decode token ranges back to strings, strip empties. |

Chunks are what get embedded and stored **one row per chunk**.

### 5.3 `rag_system/utils/embeddings.py`

| Lines | Behavior |
|-------|----------|
| 9–10 | Model name **`sentence-transformers/all-MiniLM-L6-v2`**, dimension **384**. |
| 13–16 | **`get_embedding_model()`**: `@lru_cache(maxsize=1)` loads the model **once** per process (heavy). |
| 19–30 | **`embed_texts`**: batch encodes with **`normalize_embeddings=True`** so **cosine similarity = dot product** of vectors (matches pgvector cosine ops when both are normalized). |
| 33–35 | **`embed_query`**: convenience for a single string (retrieval). |

---

## 6. Ingestion (`rag_system/ingest.py`)

All three public ingest functions share the same pipeline:

1. Resolve folder → **`list_pdfs`**.
2. For each PDF → **`load_pdf_text`** → **`chunk_text`**.
3. Collect `(source_id, chunk_text)` pairs (`source_id` is the PDF filename).
4. **`embed_texts`** on all chunk texts in batch.
5. **`_build_rows`** maps each (text, embedding) to a row dict with the right `source_type`, `clinic_id`, `chat_id`.
6. **`insert_knowledge_rows`** to Supabase.

**`_build_rows`** (lines 15–35): one chunk → one row; UUIDs stored as strings where needed; `None` for nullable columns.

| Function | Distinct settings |
|----------|-------------------|
| **`ingest_global`** (38–81) | `clinic_id=None`, `chat_id=None`, `source_type="global"`. |
| **`ingest_plan`** (84–124) | `clinic_id` provided, `chat_id=None`, `source_type="plan"`. |
| **`ingest_case_doc`** (127–169) | both IDs set, `source_type="case_doc"`. |

**Return value:** always `status`, `documents_processed` (PDFs with non-empty text), `chunks_created` (rows inserted).

**Note:** Re-ingesting the same files **adds more rows** (no dedup by default).

---

## 7. Retrieval (`rag_system/retriever.py`)

### 7.1 `_dedupe_preserve_order` (lines 12–21)

- Dedup key: **normalized** chunk text (strip + lower).
- Preserves **first occurrence order** — important because priority is **case → plan → global**.

### 7.2 `rag_retrieve` (lines 24–84)

1. **`embed_query(query)`** → query vector.
2. **`need = max(1, top_k)`** — always at least one slot.
3. **Layer 1 — case_doc:** `match_clinic_knowledge(..., "case_doc", clinic_id, chat_id, need)`.
4. Merge + dedupe; if `len(merged) >= need`, return **first `need`** via `_format_retrieval`.
5. **Layer 2 — plan:** fetch `remaining + 5` as buffer before dedupe removes overlaps with case layer.
6. If still short and **`include_global` is True**, **Layer 3 — global:** `clinic_id` and `chat_id` passed as **`None`** to RPC so SQL uses the global branch only.
7. If **`include_global` is False** (lines 71–72), return after plan/case without global rows.

### 7.3 `_format_retrieval` (lines 87–103)

- RPC returns `chunk_text`; maps to `chunks` list and builds **`metadata`** with ids, types, similarity, etc.

---

## 8. LLM (`rag_system/llm.py`)

| Lines | Behavior |
|-------|----------|
| 12–13 | Default Groq model id; fixed **unknown** phrase string. |
| 16–20 | **`get_groq_client()`**: requires `GROQ_API_KEY`. |
| 23–35 | **`groq_chat_completion`**: reads optional `GROQ_MODEL` env, **`temperature=0`** for determinism, system + user messages, returns assistant text stripped. |

---

## 9. LangGraph chat pipeline (`rag_system/graph.py`)

### 9.1 State (`ChatState`, lines 20–30)

TypedDict holds everything flowing through the graph: query, ids, `top_k`, `include_global`, retrieved `chunks`/`metadata`, built `context_block`, final `answer`/`sources`.

### 9.2 Nodes

| Node | Lines | What it does |
|------|-------|----------------|
| **node_1_retrieval** | 33–44 | Calls **`rag_retrieve`** with `top_k` (default 8 if missing) and `include_global`. Writes `chunks` + `metadata` into state. |
| **node_2_prompt_builder** | 47–57 | Zips chunks with metadata; labels each block `[source_type \| source_id]`; joins into **`context_block`**. If no chunks, block says `(no context retrieved)`. |
| **node_3_llm** | 60–72 | Builds **user** prompt with QUESTION + CONTEXT; calls **`groq_chat_completion`** with **`SYSTEM_PROMPT`** (grounding rules + unknown phrase). |
| **node_4_response_formatter** | 75–88 | Builds **`sources`** list as `source_type:source_id`; **if `chunks` is empty**, **overrides** `answer` to **`UNKNOWN_PHRASE`** and clears sources — hard guard against hallucination when retrieval is empty. |

### 9.3 Graph wiring (lines 91–104)

Linear: retrieval → prompt builder → LLM → formatter → **END**.

### 9.4 `ai_chat` (lines 118–142)

- **`get_chat_graph()`**: singleton compiled graph.
- **`graph.invoke(initial)`** with query, ids, `top_k`, `include_global`.
- Returns **`answer`** and **`sources`** only (public contract).

---

## 10. Package entry (`rag_system/__init__.py`)

Re-exports the five public functions so you can `from rag_system import ...` (lines 12–22). This is what **`main.py`** and **`run.py`** use.

---

## 11. HTTP API (`main.py`)

### 11.1 `_temp_dir_for_pdfs` (lines 36–54)

- Requires at least one file.
- Creates **`tempfile.mkdtemp`**, writes each upload as **`{index:03d}_{filename}`** to avoid collisions.
- Only **`.pdf`** suffix allowed.
- **`await upload.read()`** — async-safe for FastAPI.

### 11.2 Ingest routes

| Route | Flow |
|-------|------|
| **`POST /ingest/global`** (62–69) | Temp dir → **`ingest_global(tmp)`** → delete temp dir. |
| **`POST /ingest/plan`** (72–86) | Form **`clinic_id`** → UUID parse → **`ingest_plan(tmp, cid)`**. |
| **`POST /ingest/case-doc`** (89–105) | Form **`clinic_id`**, **`chat_id`** → **`ingest_case_doc`**. |

### 11.3 `POST /rag/retrieve` (108–127)

- **JSON body** `RagRetrieveBody`: `clinic_id`, `chat_id`, `query`, `k`, `include_global`.
- Delegates to **`rag_retrieve`** with `top_k=body.k`.

### 11.4 `POST /ai/chat` (130–180)

- **Multipart**: `message`, `clinic_id`, `chat_id`, `k`, `include_global`, optional **`files`**.
- If **`files`** present: temp dir → **`ingest_case_doc`** (case-doc for this chat) → then **`ai_chat`**.
- If ingest ran, response includes **`case_doc_ingested`** dict alongside **`answer`** / **`sources`**.

### 11.5 `GET /health` (57–59)

Liveness check for load balancers / Postman.

---

## 12. Supporting scripts (not the library core)

| File | Role |
|------|------|
| **`run.py`** | Example script: generates UUIDs, calls **`ingest_*`** on local folders, then **`rag_retrieve`** and **`ai_chat`**. |
| **`test_rag.py`** | Unit tests (mocked retrieval) + optional integration tests (real Supabase) — see `pytest.ini` markers. |

---

## 13. Configuration (environment)

| Variable | Used by |
|----------|---------|
| `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` | `db.py` |
| `GROQ_API_KEY`, optional `GROQ_MODEL` | `llm.py` |
| (implicit) HF cache | `sentence-transformers` first download |

`.env` is loaded in **`db.py`** and **`llm.py`** via `load_dotenv()`.

---

## 14. End-to-end sequence examples

### 14.1 Ingest global PDFs via API

1. Client sends multipart PDFs to **`POST /ingest/global`**.
2. **`main.py`** saves to temp dir → **`ingest_global`** → chunks → embeddings → **`insert_knowledge_rows`**.
3. Rows have `source_type=global`, `clinic_id=NULL`.

### 14.2 Ask a question (chat, no upload)

1. **`POST /ai/chat`** with message + clinic + chat IDs only.
2. Graph **retrieves** (case → plan → global per settings).
3. **Groq** generates answer; if no chunks, formatter forces **unknown phrase**.

### 14.3 Chat with case PDFs attached

1. Same as above, but **`files`** present → **`ingest_case_doc`** runs **first**, then **`ai_chat`**.
2. New chunks are visible to **same** `rag_retrieve` call inside the graph because they’re already in the DB.

---

## 15. How to read the codebase efficiently

1. **Data rules:** `001_clinic_knowledge.sql` + `db.py`.
2. **Ingest path:** `pdf_loader.py` → `chunker.py` → `embeddings.py` → `ingest.py`.
3. **Query path:** `embeddings.embed_query` → `retriever.rag_retrieve` → RPC filters.
4. **Chat path:** `graph.py` (four nodes) → `llm.py`.
5. **HTTP:** `main.py` mapping form/JSON to the above.

---

## 16. Glossary

| Term | Meaning |
|------|---------|
| **Chunk** | One stored text segment from a PDF after token-based splitting. |
| **Layer** | global / plan / case_doc — determines filters and merge priority. |
| **Tenant** | In this codebase, primarily **`clinic_id`**; case-doc adds **`chat_id`**. |
| **Grounding** | Answering only from retrieved `CONTEXT` in the prompt (+ empty-chunk guard). |

---

This guide reflects the repository layout at the time of writing. If you change embedding dimension or model, update **SQL `vector(...)`**, **`EMBEDDING_DIMENSION`**, and **`embeddings.py`** together.
