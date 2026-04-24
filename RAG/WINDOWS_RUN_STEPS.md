# Run this project on Windows

Follow these steps **in order**. Replace nothing named `path/to` with a literal path—use your real folder (this project is usually `C:\Users\Asus\Desktop\RAG`).

---

## 1. Open a terminal in the project folder

**Option A — File Explorer**

1. Open `C:\Users\Asus\Desktop\RAG` (or wherever you cloned the repo).
2. Click the address bar, type `powershell`, press Enter.

**Option B — From PowerShell**

```powershell
Set-Location "C:\Users\Asus\Desktop\RAG"
```

Do **not** run `cd /path/to/RAG` — that was only a placeholder in the README.

---

## 2. Fix “Python was not found” (pick one)

### Option A — Use the Python launcher (often already installed)

```powershell
py --version
```

If that works, use **`py -3`** everywhere the docs say `python`:

```powershell
py -3 -m venv .venv
```

### Option B — Install Python

1. Download the installer from [https://www.python.org/downloads/](https://www.python.org/downloads/).
2. Run it and enable **“Add python.exe to PATH”**.
3. Close and reopen the terminal, then:

```powershell
python --version
```

### Option C — Windows “App execution aliases” block `python`

If the Store opens when you type `python`:

1. **Settings** → **Apps** → **Advanced app settings** → **App execution aliases**.
2. Turn **off** the toggles for **python.exe** and **python3.exe** (Microsoft Store stubs).
3. Reopen the terminal and try `python` or `py` again.

---

## 3. Create and activate a virtual environment

In the project folder (`RAG`):

```powershell
py -3 -m venv .venv
```

If `py` does not work but `python` does:

```powershell
python -m venv .venv
```

**Activate** (PowerShell):

```powershell
.\.venv\Scripts\Activate.ps1
```

If you see an execution policy error:

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

Then run `.\.venv\Scripts\Activate.ps1` again.

Your prompt should show `(.venv)` when it is active.

---

## 4. Install dependencies

With the venv **active**:

```powershell
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

(Or `py -3 -m pip install -r requirements.txt` if you use `py` for everything.)

---

## 5. Configure environment variables

1. Copy `.env.example` to `.env` in the same folder as `requirements.txt`.
2. Edit `.env` and set the values below.

### Checklist (important)

| Variable | Where to get it | Common mistake |
|----------|------------------|----------------|
| `SUPABASE_URL` | Supabase → **Project Settings** → **API** → **Project URL** | Trailing spaces or wrong project |
| `SUPABASE_SERVICE_KEY` | Same page → **`service_role`** secret (Reveal) | Using **anon** / **publishable** key — Python ingest + RPC need **`service_role`** |
| `GROQ_API_KEY` | [Groq Console](https://console.groq.com/) → API keys | Missing or wrong key |

**How to know the Supabase key is correct**

- The **`service_role`** key is usually a **long** string starting with **`eyJ`** (JWT). It is labeled **secret** and must not be exposed in the browser or mobile apps.
- Keys labeled **anon**, **publishable**, or **`sb_publishable_...`** are **not** a substitute for `SUPABASE_SERVICE_KEY` in this project. They will often fail on insert or RPC calls.

**Format**

- No quotes around values in `.env`.
- No spaces around `=`.
- One variable per line.

Never commit `.env`.

---

## 6. Supabase database

Do this **after** step 5 — the SQL step does not read your `.env`, but the app will fail later if the wrong key is used.

### 6a. Enable the `vector` extension (if SQL fails on “extension”)

1. Supabase Dashboard → **Database** → **Extensions**.
2. Search for **`vector`** (pgvector).
3. Enable it.

Then continue with 6b.

### 6b. Run the migration SQL

1. Open **SQL Editor** → **New query**.
2. Open the file from your PC: `supabase\migrations\001_clinic_knowledge.sql` (use the **latest** version from this repo).
3. Paste the **entire** script and click **Run**.

**Verify**

- **Table Editor** → table **`clinic_knowledge`** exists.
- **Database** → **Functions** → **`match_clinic_knowledge`** exists (schema `public`).

### 6c. If you still get an error (typical)

| Error / symptom | What to do |
|------------------|------------|
| Permission denied for `create extension` | Do **6a** (enable **vector** in Dashboard), then run the script again **without** the `create extension` line, or run only the table + function parts. |
| IVFFlat / index / training / empty table | Use the **updated** migration in this repo: it uses **HNSW** instead of IVFFlat so it works on an empty table. |
| `hnsw` / operator class not found | Your Postgres/pgvector may be older. In SQL Editor, run only the `create table` and `create or replace function` parts; **skip** the `create index ... hnsw` block, then add an index later after data exists (Supabase docs). |
| Function works in SQL but Python fails | Check **step 5**: `SUPABASE_SERVICE_KEY` must be **service_role**. |

---

## 7. Quick checks

From the project root, with venv active:

```powershell
python -c "from rag_system import ingest_global; print('OK')"
```

Run tests (no cloud calls for unit tests):

```powershell
python -m pytest test_rag.py -m unit -q
```

---

## 8. Ingest and chat (after DB + keys are set)

### Option A — HTTP API (Postman)

```powershell
python -m uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Then follow **[POSTMAN.md](POSTMAN.md)** (`POST /ingest/*`, `POST /rag/retrieve`, `POST /ai/chat`).

### Option B — Python script

From the project root, for example:

```powershell
python -c "from rag_system import ingest_global; print(ingest_global(r'C:\Users\Asus\Desktop\RAG\Global_knowledge'))"
```

Adjust paths to your machine.

---

## Quick reference

| Problem | What to do |
|--------|------------|
| `cd /path/to/RAG` fails | Use `Set-Location "C:\Users\Asus\Desktop\RAG"` (your real path). |
| `python` not found | Try `py -3`, install Python with PATH, or disable Store app aliases. |
| `Activate.ps1` blocked | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once. |
| Import errors | Run commands from the `RAG` folder; venv must be activated. |
| `uvicorn` is not recognized | Use **`python -m uvicorn main:app --reload --host 0.0.0.0 --port 8000`** (venv active). Install: `python -m pip install "uvicorn[standard]"`. |
| Supabase SQL migration error | Enable **vector** extension (Dashboard); use latest `001_...sql` (HNSW index); use **service_role** key in `.env` for Python. |
| Ingest / RPC “permission” or 401 errors | `SUPABASE_SERVICE_KEY` must be **service_role** JWT (`eyJ...`), not anon/publishable. |
