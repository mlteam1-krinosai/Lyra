# Modular multi-layer RAG system

Production-oriented retrieval-augmented generation for clinic workflows: **global** (shared), **plan** (clinic-specific), and **case_doc** (chat-specific). Data is stored in **Supabase** (Postgres + **pgvector**), embeddings use **sentence-transformers**, orchestration uses **LangGraph**, and answers use the **Groq** API (LLaMA-class models).

This package exposes **five callable functions** and a **FastAPI** app in `main.py` with PRD-aligned routes (`POST /ingest/*`, `POST /rag/retrieve`, `POST /ai/chat`). Run with **Uvicorn**; test with **Postman** — see [POSTMAN.md](POSTMAN.md).

---

## Features

- **Multi-tenancy:** Retrieval always filters by `clinic_id` where applicable; no cross-clinic leakage.
- **Case-doc isolation:** `case_doc` rows are filtered by both `clinic_id` and `chat_id`; chunks never mix across chats.
- **Retrieval priority:** `case_doc` → `plan` → `global`, with duplicate text removed and a configurable `top_k`.
- **Grounded answers:** The LLM is instructed to answer only from retrieved context; if nothing relevant is retrieved, the pipeline returns:  
  `I don't know based on the provided documents`

---

## Tech stack

| Layer | Choice |
|--------|--------|
| Language | Python 3.10+ |
| Vectors / DB | Supabase (Postgres + pgvector) |
| Embeddings | `sentence-transformers/all-MiniLM-L6-v2` (384-dim) |
| Chunking | tiktoken (~500 tokens, 50 overlap) |
| PDFs | pypdf |
| Orchestration | LangGraph |
| LLM | Groq (e.g. `llama-3.1-8b-instant`) |

---

## Repository layout

```
RAG/
├── Global_knowledge/     # PDFs for global layer (optional local folder name)
├── Plan/                 # Clinic plan PDFs
├── Clinic-doc/           # Case / chat PDFs
├── rag_system/
│   ├── ingest.py         # ingest_global, ingest_plan, ingest_case_doc
│   ├── retriever.py      # rag_retrieve
│   ├── llm.py            # Groq client
│   ├── graph.py          # LangGraph ai_chat pipeline
│   ├── db.py             # Supabase insert + RPC
│   └── utils/
│       ├── pdf_loader.py
│       ├── chunker.py
│       └── embeddings.py
├── main.py               # FastAPI app (Uvicorn)
├── supabase/migrations/
│   └── 001_clinic_knowledge.sql
├── test_rag.py
├── POSTMAN.md
├── FULL_SYSTEM_GUIDE.md   # architecture + every module explained
├── requirements.txt
├── pytest.ini
└── .env.example
```

Folder names for PDFs are configurable: pass any path into the ingest functions.

---

## Database model

Single table **`clinic_knowledge`** (recommended over splitting globals):

| Column | Type | Notes |
|--------|------|--------|
| `id` | `uuid` | Primary key |
| `text` | `text` | Chunk text |
| `embedding` | `vector(384)` | Must match MiniLM dimension |
| `clinic_id` | `uuid`, nullable | **`NULL` only for `source_type = 'global'`** |
| `source_type` | `text` | `'global'`, `'plan'`, or `'case_doc'` |
| `source_id` | `text` | File name or logical id |
| `chat_id` | `uuid`, nullable | **Required in practice for `case_doc`** (stored per row) |
| `created_at` | `timestamptz` | Default `now()` |

RPC **`match_clinic_knowledge`** runs cosine similarity (`<=>`) with strict filters:

- **global:** `source_type = 'global'` and `clinic_id IS NULL`
- **plan:** `source_type = 'plan'` and `clinic_id = :clinic_id`
- **case_doc:** `source_type = 'case_doc'` and `clinic_id` + `chat_id` match

Apply the migration in the Supabase SQL editor (or your migration runner):

`supabase/migrations/001_clinic_knowledge.sql`

---

## Environment variables

Copy `.env.example` to `.env` and fill in:

| Variable | Purpose |
|----------|---------|
| `SUPABASE_URL` | Project URL |
| `SUPABASE_SERVICE_KEY` | **Service role** key (server-side ingest + RPC; keep secret) |
| `GROQ_API_KEY` | Groq API key |
| `GROQ_MODEL` | Optional; default in code is `llama-3.1-8b-instant` |

Never commit `.env` or real keys.

---

## Installation

```bash
cd /path/to/RAG
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate

pip install -r requirements.txt
```

**Windows:** If `cd /path/to/RAG` or `python` fails, follow **[WINDOWS_RUN_STEPS.md](WINDOWS_RUN_STEPS.md)** (real paths, `py -3`, venv activation, Store alias fix).

Ensure the embedding model can download from Hugging Face on first run (or set `HF_HOME` / offline cache as needed).

### Run the FastAPI server

```bash
python -m uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

On Windows, if `uvicorn` alone is “not recognized”, use **`python -m uvicorn`** (with your venv activated) so the module runs without relying on the `Scripts` folder on PATH.

Open **http://127.0.0.1:8000/docs** for interactive OpenAPI. Before any ingestion, the vector DB is empty; **retrieve** and **chat** return empty context / “unknown” until you ingest PDFs.

| Method | Path | Body |
|--------|------|------|
| `POST` | `/ingest/global` | `multipart/form-data`: field `files` (one or more PDFs) |
| `POST` | `/ingest/plan` | `multipart`: `clinic_id` (UUID string) + `files` |
| `POST` | `/ingest/case-doc` | `multipart`: `clinic_id`, `chat_id` + `files` (optional path for case PDFs) |
| `POST` | `/rag/retrieve` | JSON: `clinic_id`, `chat_id`, `query`, optional `k` (default 8), `include_global` |
| `POST` | `/ai/chat` | `multipart`: `message`, `clinic_id`, `chat_id`, optional `k`, `include_global`, optional **`files`** (case PDFs — same layer as case-doc) |

**Ingestion expectations:** For normal use, **global + plan** should always be ingested for the clinic. **Case-doc** is optional: either `POST /ingest/case-doc` or attach PDFs on **`POST /ai/chat`** (same `clinic_id` / `chat_id`); you do not need both.

`GET /health` returns `{"status":"ok"}`.

---

## Public API (five functions)

Import from the package:

```python
from rag_system import (
    ingest_global,
    ingest_plan,
    ingest_case_doc,
    rag_retrieve,
    ai_chat,
)
```

### 1. `ingest_global(folder_path: str) -> dict`

- Reads all PDFs in `folder_path` (non-recursive).
- Chunks, embeds, inserts with `source_type="global"`, `clinic_id=None`, `chat_id=None`.

**Returns:** `{"status": "success", "documents_processed": N, "chunks_created": M}`

### 2. `ingest_plan(folder_path: str, clinic_id: str | UUID) -> dict`

- Same pipeline for `Plan/`-style PDFs with `source_type="plan"` and the given `clinic_id`.

### 3. `ingest_case_doc(folder_path: str, clinic_id: str | UUID, chat_id: str | UUID) -> dict`

- Case PDFs with `source_type="case_doc"` and **both** `clinic_id` and `chat_id` set on every chunk.

### 4. `rag_retrieve(query, clinic_id, chat_id, top_k=5, *, include_global=True) -> dict`

- Embeds the query, searches layers in priority order, deduplicates by normalized text, caps at `top_k`.
- If `include_global=False`, only `case_doc` and `plan` are used (matches PRD “optional global” behavior).

**Returns:** `{"chunks": [...], "metadata": [...]}`  
Metadata entries include `source_type`, `source_id`, `clinic_id`, `chat_id`, `similarity`, etc.

### 5. `ai_chat(query, clinic_id, chat_id, *, top_k=8, include_global=True) -> dict`

- **LangGraph** pipeline:
  1. **node_1:** `rag_retrieve`
  2. **node_2:** Build context block from chunks + labels
  3. **node_3:** Groq chat completion (grounded prompt)
  4. **node_4:** Format `answer` and `sources`; if no chunks were retrieved, answer is forced to the unknown phrase

**Returns:** `{"answer": str, "sources": list}`

---

## Example usage

```python
import uuid
from pathlib import Path

from rag_system import (
    ingest_global,
    ingest_plan,
    ingest_case_doc,
    rag_retrieve,
    ai_chat,
)

ROOT = Path(__file__).resolve().parent

clinic_a = uuid.uuid4()
chat_1 = uuid.uuid4()

# One-time or periodic ingestion
ingest_global(str(ROOT / "Global_knowledge"))
ingest_plan(str(ROOT / "Plan"), clinic_a)
ingest_case_doc(str(ROOT / "Clinic-doc"), clinic_a, chat_1)

# Retrieval only
out = rag_retrieve("What does the plan say about referrals?", clinic_a, chat_1, top_k=5)
print(out["chunks"][:1], out["metadata"][:1])

# Full RAG answer
result = ai_chat(
    "Summarize the case documents for this visit.",
    clinic_a,
    chat_1,
    top_k=8,
    include_global=True,
)
print(result["answer"])
print(result["sources"])
```

Run from the project root (or install the package with `pip install -e .` if you add a `pyproject.toml`) so `rag_system` imports resolve.

---

## Testing

```bash
# Fast unit tests (mocked DB / embeddings)
pytest test_rag.py -m unit

# Integration tests: require valid .env, applied migration, and network
pytest test_rag.py -m integration
```

Integration tests ingest into your real Supabase project; use a dev project or expect extra rows in `clinic_knowledge`.

---

## Operational notes

- **Clearing the vector table:** Run `python clear_knowledge.py --all --yes` to wipe `clinic_knowledge` before loading new global/plan/case data (see script help for scoped deletes). Or call `delete_all_clinic_knowledge()` / `delete_global_knowledge()` / etc. from `rag_system.db`.
- **Re-ingestion:** Current ingest logic **inserts** new rows. For production, add deduplication, versioning, or delete-by-`source_id` before re-import if you need idempotent jobs.
- **Vector index:** The migration uses an **HNSW** index on `embedding` (works on empty tables). Older docs mentioned IVFFlat, which often errors before you have data.
- **Security:** Use the **service role** only on trusted backends; never expose it in browsers or mobile clients.

---

## License

Specify your license here (project default not set).
