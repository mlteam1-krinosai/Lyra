"""
FastAPI layer for Lyra RAG (PRD-aligned routes).

Run locally:
  python -m uvicorn main:app --reload --host 0.0.0.0 --port 8000

Postman:
  - **Global / plan / case-doc ingest**: form-data with **files** + ids as documented.
  - **/rag/retrieve**: raw JSON.
  - **/ai/chat**: form-data — **message**, **clinic_id**, **chat_id**, optional **files**
    (case PDFs for this chat, same as case-doc layer). Global + plan should be ingested
    separately; case-doc is optional here or via /ingest/case-doc.
"""

from __future__ import annotations

import json
import shutil
import tempfile
from pathlib import Path
from uuid import UUID

from fastapi.middleware.cors import CORSMiddleware
from fastapi import Query
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field

from rag_system import ai_chat, ingest_case_doc, ingest_global, ingest_plan
from rag_system.categories import CATEGORIES

app = FastAPI(
    title="Lyra RAG API",
    description=(
        "Multi-layer RAG. Expected usage: **always** ingest global + plan for a clinic; "
        "**case-doc** is optional and can be supplied either via `POST /ingest/case-doc` "
        "or by attaching PDFs on `POST /ai/chat` (same storage & retrieval rules)."
    ),
    version="1.0.0",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],  
)


@app.get("/")
def root():
    """Ngrok/browser often opens `/` first; avoid a bare 404."""
    return {
        "service": "Lyra RAG API",
        "docs": "/docs",
        "health": "/health",
        "chat": "POST /ai/chat (multipart: message, clinic_id, chat_id)",
        "hint": "GET /ai/chat explains the same; do not use the site root for chat.",
    }


async def _temp_dir_for_pdfs(files: list[UploadFile]) -> str:
    """
    Save uploaded PDFs to a temp directory for ingest_* functions (they expect a folder path).

    Filenames are prefixed with index to avoid collisions. Only .pdf suffix allowed.
    """
    if not files:
        raise HTTPException(status_code=400, detail="Provide at least one PDF in `files`.")
    tmp = tempfile.mkdtemp(prefix="rag_ingest_")
    try:
        for i, upload in enumerate(files):
            name = Path(upload.filename or "doc.pdf").name
            if Path(name).suffix.lower() != ".pdf":
                shutil.rmtree(tmp, ignore_errors=True)
                raise HTTPException(status_code=400, detail=f"Only .pdf files allowed, got: {name}")
            dest = Path(tmp) / f"{i:03d}_{name}"
            content = await upload.read()
            dest.write_bytes(content)
    except HTTPException:
        raise
    except Exception as exc:
        shutil.rmtree(tmp, ignore_errors=True)
        raise HTTPException(status_code=400, detail=f"Failed to save uploads: {exc}") from exc
    return tmp


@app.get("/health")
def health():
    """Liveness probe for orchestration / Postman."""
    return {"status": "ok"}


@app.get("/categories")
def get_categories():
    """
    Return the list of valid True North OS category IDs and their descriptions.
    Intended for admin UI to populate a category selector when uploading global docs.
    """
    return {
        "categories": [
            {"id": c["id"], "label": c["label"], "description": c["description"]}
            for c in CATEGORIES
        ]
    }


@app.post("/ingest/global")
async def post_ingest_global(
    folder: str = Form(..., description="The category/folder name for these documents"),
    files: list[UploadFile] = File(..., description="One or more PDFs"),
):
    """Ingest PDFs into the global corpus (categorized)."""
    tmp = await _temp_dir_for_pdfs(files)
    try:
        return ingest_global(tmp, category=folder)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


from typing import List

@app.post("/ingest/plan")
async def ingest_plan_api(
    clinic_id: str = Form(...),  # 🔥 change UUID → str
    files: List[UploadFile] = File(...)
):
    try:
        clinic_uuid = UUID(clinic_id)  # convert manually

        with tempfile.TemporaryDirectory() as tmpdir:
            for file in files:
                file_path = Path(tmpdir) / file.filename
                with open(file_path, "wb") as f:
                    shutil.copyfileobj(file.file, f)

            result = ingest_plan(tmpdir, clinic_uuid)

        return result

    except Exception as e:
        print("ERROR in /ingest/plan:", str(e))  # 🔥 IMPORTANT
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/ingest/case-doc")
async def post_ingest_case_doc(
    clinic_id: str = Form(..., description="Clinic UUID"),
    chat_id: str = Form(..., description="Chat UUID (case-doc isolation)"),
    files: list[UploadFile] = File(..., description="One or more case PDFs"),
):
    """Ingest PDFs as case/chat-scoped knowledge (retrieval filters by clinic_id + chat_id)."""
    try:
        cid = UUID(clinic_id)
        hid = UUID(chat_id)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=f"Invalid UUID: {e}") from e
    tmp = await _temp_dir_for_pdfs(files)
    try:
        return ingest_case_doc(tmp, cid, hid)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


@app.get("/ai/chat")
def get_ai_chat_info():
    """
    Browsers open this URL with GET; chat itself is POST-only.
    Return a clear hint instead of 405 Method Not Allowed.
    """
    return {
        "message": "Lyra chat expects HTTP POST, not GET (opening this URL in a tab always uses GET).",
        "method": "POST",
        "content_type": "multipart/form-data",
        "form_fields": {
            "required": ["message", "clinic_id", "chat_id"],
            "optional": ["k", "summary", "history", "files (PDF uploads)"],
        },
        "try_it": "Open GET /docs and use POST /ai/chat → Try it out",
    }


@app.post("/ai/chat")
async def post_ai_chat(
    message: str = Form(..., description="User question"),
    clinic_id: str = Form(..., description="Clinic UUID"),
    chat_id: str = Form(..., description="Chat UUID (isolates case-doc)"),
    k: int = Form(8, description="Top-k for retrieval", ge=1, le=50),
    summary: str = Form("", description="Rolling chat summary for long-session memory"),
    history: str = Form("[]", description="JSON array of prior messages [{role, content}, ...]"),
    files: list[UploadFile] | None = File(
        None,
        description="Optional PDFs for this chat — ingested as case_doc (same as /ingest/case-doc) before answering",
    ),
):
    """
    Grounded chat via LangGraph + Groq.

    Accepts conversation history as a JSON string for multi-turn context.
    Optional **files**: ingested as case-doc for this clinic/chat before retrieval.
    """
    try:
        cid = UUID(clinic_id)
        hid = UUID(chat_id)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=f"Invalid UUID: {e}") from e

    msg = (message or "").strip()
    if not msg:
        raise HTTPException(status_code=422, detail="message cannot be empty")

    # Parse conversation history from JSON string
    try:
        parsed_history = json.loads(history) if history else []
        if not isinstance(parsed_history, list):
            parsed_history = []
    except (json.JSONDecodeError, TypeError):
        parsed_history = []

    # Optional: push uploads through same pipeline as POST /ingest/case-doc
    case_ingest_summary: dict | None = None
    if files:
        tmp = await _temp_dir_for_pdfs(files)
        try:
            case_ingest_summary = ingest_case_doc(tmp, cid, hid)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    out = ai_chat(
        msg,
        cid,
        hid,
        top_k=k,
        history=parsed_history,
        summary=(summary or "").strip(),
    )
    if case_ingest_summary is not None:
        return {**out, "case_doc_ingested": case_ingest_summary}
    return out


@app.post("/ai/summarize")
async def post_ai_summarize(payload: dict):
    """
    Update a rolling chat summary from recent messages.
    Expects JSON: { summary: string, messages: [{role, content}, ...] }
    Returns: { summary: string }
    """
    from rag_system.llm import groq_chat_completion

    summary = (payload.get("summary") or "").strip()
    messages = payload.get("messages") or []
    if not isinstance(messages, list):
        messages = []

    # Build a compact summarization prompt (no RAG)
    system = (
        "You update a rolling conversation summary for a dental admin assistant chat. "
        "Keep it short, factual, and specific. Do not add disclaimers. "
        "Return ONLY the updated summary text."
    )
    # We pass recent turns as history so the model can compress them
    prompt = (
        "Update the rolling summary using the recent messages. "
        "Preserve key facts (payer names, plan rules, frequencies, deductibles, steps decided). "
        "Target length: 8-12 bullet points or a short paragraph.\n\n"
        f"Current summary:\n{summary or '(empty)'}"
    )

    new_summary = groq_chat_completion(system, prompt, history=messages)
    return {"summary": new_summary}

import urllib.parse # <--- Add this at the top of main.py if not already there

@app.delete("/plan/{plan_id}")
async def delete_plan_api(
    plan_id: str, 
    clinic_id: str = Query(...), 
    file_path: str = Query(...), 
    file_name: str = Query(...)
):
    """Admin-level deletion of a plan from Storage, Database, and Vector Embeddings."""
    from rag_system.db import get_supabase_client
    client = get_supabase_client()
    
    # 🔥 Force decode any `%2F` back into standard slashes `/`
    decoded_path = urllib.parse.unquote(file_path)
    
    try:
        # 1. Delete the PDF from Supabase Storage Bucket using Service Key
        client.storage.from_("plan-documents").remove([decoded_path])
        
        # 2. Delete the record from the insurance_plans table
        client.table("insurance_plans").delete().eq("id", plan_id).execute()
        
        # 3. Delete the AI Embeddings from clinic_knowledge
        client.table("clinic_knowledge").delete()\
            .eq("metadata->>clinic_id", clinic_id)\
            .ilike("metadata->>source", f"%{file_name}%")\
            .execute()
            
        return {"success": True}
    except Exception as e:
        print(f"Delete Error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.delete("/global/{file_name}")
async def delete_global_doc_api(file_name: str, file_path: str = Query(...)):
    """Admin-level deletion of a global document from Storage and AI Embeddings."""
    from rag_system.db import get_supabase_client
    client = get_supabase_client()
    
    # 🔥 Force decode any `%2F` back into standard slashes `/`
    decoded_path = urllib.parse.unquote(file_path)
    
    try:
        # 1. Delete the PDF from Supabase Storage Bucket using Service Key
        client.storage.from_("global-documents").remove([decoded_path])

        # 2. Delete Vector Embeddings from global_knowledge
        client.table("global_knowledge").delete()\
            .ilike("metadata->>source", f"%{file_name}%")\
            .execute()
            
        return {"success": True}
    except Exception as e:
        print(f"Global Delete Error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# 1. DELETE FOLDER ENDPOINT
@app.delete("/global/folder/{folder_name}")
async def delete_global_folder(folder_name: str):
    """Deletes an entire folder from Storage and scrubs AI Vector memory."""
    from rag_system.db import get_supabase_client
    client = get_supabase_client()
    
    # 1. Wipe AI Vector Memory
    # Deletes all chunks where metadata->>'category' == folder_name
    client.table("global_knowledge") \
          .delete() \
          .eq("metadata->>category", folder_name) \
          .execute()
          
    # 2. Delete Physical Files from Storage
    # We must list the files first because Supabase requires exact paths to remove
    res = client.storage.from_("global-documents").list(f"global/{folder_name}")
    files = res if isinstance(res, list) else []
    
    if files:
        paths_to_delete = [f"global/{folder_name}/{f['name']}" for f in files]
        client.storage.from_("global-documents").remove(paths_to_delete)
        
    return {"status": "success", "message": f"Deleted folder {folder_name}"}


# 2. RENAME FOLDER ENDPOINT
@app.put("/global/folder/{old_folder}")
async def rename_global_folder(old_folder: str, new_name: str):
    """Renames a folder by updating vector metadata and moving storage files."""
    from rag_system.db import get_supabase_client
    client = get_supabase_client()
    
    # 1. Update AI Vector Memory
    try:
        client.rpc("update_global_knowledge_category", {
            "old_category": old_folder,
            "new_category": new_name
        }).execute()
    except Exception as e:
        print(f"Notice: Vector update returned an error or was empty: {e}")
    
    # 2. Move Physical Files in Storage
    res = client.storage.from_("global-documents").list(f"global/{old_folder}")
    files = res if isinstance(res, list) else []
    
    files_moved = 0
    for f in files:
        old_path = f"global/{old_folder}/{f['name']}"
        new_path = f"global/{new_name}/{f['name']}"
        try:
            client.storage.from_("global-documents").move(old_path, new_path)
            files_moved += 1
        except Exception as e:
            print(f"Notice: Could not move {f['name']} - {e}")
            
    # 3. ONLY upload .emptyFolder if the new folder has absolutely nothing in it.
    if files_moved == 0:
        try:
            # Check if it somehow already exists before trying to upload
            existing = client.storage.from_("global-documents").list(f"global/{new_name}", search=".emptyFolder")
            if not existing or len(existing) == 0:
                client.storage.from_("global-documents").upload(
                    f"global/{new_name}/.emptyFolder", 
                    b""
                )
        except Exception as e:
            print(f"Notice: Dummy file creation skipped: {e}")
    
    return {"status": "success", "message": f"Renamed to {new_name}"}