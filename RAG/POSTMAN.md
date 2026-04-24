# Postman: Lyra RAG API

1. Start the server (from project root, venv active):

   ```bash
   python -m uvicorn main:app --reload --host 0.0.0.0 --port 8000
   ```

   Use `py -3 -m uvicorn ...` if `python` is not on PATH. If `uvicorn` is not found as a bare command, that is normal on Windows — the `-m` form always works when the package is installed in the active environment.

2. Base URL: `http://127.0.0.1:8000`

3. Optional: `GET http://127.0.0.1:8000/health` → should return `{"status":"ok"}`.

**Body types:** only **`POST /rag/retrieve`** uses **raw JSON**. Ingest routes and **`POST /ai/chat`** use **form-data** (including optional `files` on chat).

---

## Ingest routes (multipart)

Use **Body** → **form-data** (not raw JSON).

### `POST /ingest/global`

| Key | Type | Value |
|-----|------|--------|
| `files` | File | Select one or more `.pdf` files |

You can add multiple rows with the same key `files` (Postman allows multiple files under one key in recent versions), or use **Bulk Edit** / duplicate keys depending on your Postman version. If the UI only allows one file per key, add another form field with key `files` again.

### `POST /ingest/plan`

| Key | Type | Value |
|-----|------|--------|
| `clinic_id` | Text | A clinic UUID, e.g. `550e8400-e29b-41d4-a716-446655440000` |
| `files` | File | One or more PDFs |

### `POST /ingest/case-doc`

| Key | Type | Value |
|-----|------|--------|
| `clinic_id` | Text | Same clinic UUID as plan |
| `chat_id` | Text | A chat UUID (e.g. `660e8400-e29b-41d4-a716-446655440001`) |
| `files` | File | One or more PDFs |

Successful responses look like:

```json
{"status":"success","documents_processed":1,"chunks_created":N}
```

---

## `POST /rag/retrieve`

**Body** → **raw** → **JSON**:

```json
{
  "clinic_id": "550e8400-e29b-41d4-a716-446655440000",
  "chat_id": "660e8400-e29b-41d4-a716-446655440001",
  "query": "What does the plan say about referrals?",
  "k": 8,
  "include_global": true
}
```

Response:

```json
{
  "chunks": ["..."],
  "metadata": [{ "source_type": "...", "source_id": "...", ... }]
}
```

---

## `POST /ai/chat`

Use **Body** → **form-data** (not raw JSON).

| Key | Type | Required | Value |
|-----|------|----------|--------|
| `message` | Text | Yes | User question |
| `clinic_id` | Text | Yes | Clinic UUID |
| `chat_id` | Text | Yes | Chat UUID |
| `k` | Text | No | Default `8` (top-k) |
| `include_global` | Text | No | `true` or `false` (default true) |
| `files` | File | No | Zero or more **case PDFs** for this chat |

If you attach **`files`**, they are ingested as **case-doc** (same as `POST /ingest/case-doc`) for this `clinic_id` + `chat_id`, then the model answers. You **do not** have to call `/ingest/case-doc` separately when you upload PDFs here.

Typical setup: always run **global** + **plan** ingest first; **case-doc** is optional (either this upload or `/ingest/case-doc`).

Response (no files on this request):

```json
{
  "answer": "...",
  "sources": ["global:000_file.pdf", ...]
}
```

Response (when PDFs were attached):

```json
{
  "answer": "...",
  "sources": ["case_doc:000_doc.pdf", ...],
  "case_doc_ingested": {
    "status": "success",
    "documents_processed": 1,
    "chunks_created": 12
  }
}
```

---

## Order of operations for a first test

1. **Ingest global** (shared PDFs).  
2. **Ingest plan** with `clinic_id` A.  
3. **Case PDFs** (pick one): **either** `POST /ingest/case-doc` with `clinic_id` A + `chat_id` C **or** skip and attach PDFs on **`POST /ai/chat`** instead.  
4. **Retrieve** with `clinic_id` A, `chat_id` C, and a query (JSON).  
5. **AI chat** with the same IDs (form-data); add `files` when you want case-doc ingestion in the same request.

Use the **same** UUID strings for `clinic_id` and `chat_id` across steps so retrieval and chat stay aligned.

---

## Troubleshooting

| Issue | Check |
|--------|--------|
| 422 on ingest | `clinic_id` / `chat_id` must be valid UUID strings. |
| `documents_processed: 0` | PDFs empty or wrong field name (`files` must be PDF). |
| Empty `chunks` | Nothing ingested yet, or query does not match; ingest first. |
| 500 on chat / ingest | `.env` (Supabase + Groq), migration applied, `SUPABASE_SERVICE_KEY` = **service_role**. |
