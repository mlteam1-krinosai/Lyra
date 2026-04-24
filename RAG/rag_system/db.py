"""
Supabase (Postgres + pgvector) access: inserts and similarity RPC.

Uses the service role key so inserts and RPC calls work from a trusted backend.
The SQL function `match_clinic_knowledge` enforces tenant filters (see migration file).
"""

from __future__ import annotations

import os
from typing import Any
from uuid import UUID

from dotenv import load_dotenv
from supabase import Client, create_client

load_dotenv()

# Must match `vector(384)` in Supabase and sentence-transformers/all-MiniLM-L6-v2
EMBEDDING_DIMENSION = 384


def get_supabase_client() -> Client:
    """Create Supabase client from SUPABASE_URL + SUPABASE_SERVICE_KEY."""
    url = os.environ.get("SUPABASE_URL")
    key = os.environ.get("SUPABASE_SERVICE_KEY")
    if not url or not key:
        raise RuntimeError(
            "Set SUPABASE_URL and SUPABASE_SERVICE_KEY in the environment or .env file."
        )
    return create_client(url, key)


def _as_uuid(value: str | UUID | None) -> str | None:
    """Serialize UUID for JSON-RPC; None stays None for global-layer RPC args."""
    if value is None:
        return None
    if isinstance(value, UUID):
        return str(value)
    return str(value)


# // 🔷 NEW: insert into global_knowledge
def insert_global_rows(rows):
    client = get_supabase_client()
    batch_size = 50

    for i in range(0, len(rows), batch_size):
        chunk = rows[i:i+batch_size]
        res = client.table("global_knowledge").insert(chunk).execute()
        if res.data is None and hasattr(res, "error") and res.error:
            raise RuntimeError(f"Global insert failed: {res.error}")


# // 🔷 NEW: insert into clinic_knowledge (replacement for generic insert)
def insert_clinic_rows(rows):
    client = get_supabase_client()
    batch_size = 50

    for i in range(0, len(rows), batch_size):
        chunk = rows[i:i+batch_size]
        res = client.table("clinic_knowledge").insert(chunk).execute()
        if res.data is None and hasattr(res, "error") and res.error:
            raise RuntimeError(f"Clinic insert failed: {res.error}")


# // 🔷 NEW: global retrieval (no category filter — used in ALL fallback)
def match_global_knowledge(query_embedding, match_count: int):
    client = get_supabase_client()
    response = client.rpc(
        "match_global_knowledge",
        {
            "query_embedding": query_embedding,
            "match_count": int(match_count),
        },
    ).execute()
    return response.data or []


# // 🔷 NEW: global retrieval filtered to a specific True North OS category
def match_global_knowledge_category(
    query_embedding,
    match_count: int,
    category: str,
):
    """
    Similarity search within global_knowledge filtered by metadata->>'category'.

    Calls the Supabase RPC `match_global_knowledge_category`.
    Requires the migration in supabase/migrations/add_category_routing.sql.
    """
    client = get_supabase_client()
    response = client.rpc(
        "match_global_knowledge_category",
        {
            "query_embedding": query_embedding,
            "match_count": int(match_count),
            "p_category": category,
        },
    ).execute()
    return response.data or []


# // 🔷 NEW: global retrieval for docs that were ingested without a category tag
def match_global_knowledge_uncategorized(query_embedding, match_count: int):
    """
    Similarity search within global_knowledge where metadata->>'category' IS NULL.
    Always included in the ALL-fallback path so untagged legacy docs are reachable.
    Calls the Supabase RPC `match_global_knowledge_uncategorized`.
    """
    client = get_supabase_client()
    response = client.rpc(
        "match_global_knowledge_uncategorized",
        {
            "query_embedding": query_embedding,
            "match_count": int(match_count),
        },
    ).execute()
    return response.data or []


def match_clinic_knowledge(
    query_embedding,
    match_count: int,
    clinic_id,
    chat_id,
    source_type: str | None = None,
):
    client = get_supabase_client()  # 👈 Add this line to initialize the client
    response = client.rpc(          # 👈 Change 'supabase.rpc' to 'client.rpc'
        "match_clinic_knowledge",
        {
            "query_embedding": query_embedding,
            "match_count": int(match_count),
            "p_clinic_id": str(clinic_id) if clinic_id else None,
            "p_chat_id": str(chat_id) if chat_id else None,
            "p_source_type": source_type,
        },
    ).execute()

    return response.data or []
    
    # PostgREST requires a filter on delete; this UUID is never used as a real primary key.
_NIL_UUID = "00000000-0000-0000-0000-000000000000"


def delete_all_clinic_knowledge() -> None:
    """Remove every row from clinic_knowledge (global, plan, and case_doc)."""
    client = get_supabase_client()
    res = client.table("clinic_knowledge").delete().neq("id", _NIL_UUID).execute()
    if hasattr(res, "error") and res.error:
        raise RuntimeError(f"Supabase delete failed: {res.error}")


def delete_global_knowledge() -> None:
    """Remove only rows with source_type = global (clinic_id NULL)."""
    client = get_supabase_client()
    res = client.table("clinic_knowledge").delete().eq("source_type", "global").execute()
    if hasattr(res, "error") and res.error:
        raise RuntimeError(f"Supabase delete failed: {res.error}")


def delete_plan_knowledge(clinic_id: str | UUID) -> None:
    """Remove all plan chunks for one clinic."""
    client = get_supabase_client()
    res = (
        client.table("clinic_knowledge")
        .delete()
        .eq("source_type", "plan")
        .eq("clinic_id", str(clinic_id))
        .execute()
    )
    if hasattr(res, "error") and res.error:
        raise RuntimeError(f"Supabase delete failed: {res.error}")


def delete_case_doc_knowledge(clinic_id: str | UUID, chat_id: str | UUID) -> None:
    """Remove all case_doc chunks for one clinic + chat."""
    client = get_supabase_client()
    res = (
        client.table("clinic_knowledge")
        .delete()
        .eq("source_type", "case_doc")
        .eq("clinic_id", str(clinic_id))
        .eq("chat_id", str(chat_id))
        .execute()
    )
    if hasattr(res, "error") and res.error:
        raise RuntimeError(f"Supabase delete failed: {res.error}")


def delete_clinic_scoped_knowledge(clinic_id: str | UUID) -> None:
    """
    Remove all plan and case_doc rows for a clinic (does not touch global).

    Use when refreshing everything for one clinic without wiping org-wide global.
    """
    delete_plan_knowledge(clinic_id)
    client = get_supabase_client()
    res = (
        client.table("clinic_knowledge")
        .delete()
        .eq("source_type", "case_doc")
        .eq("clinic_id", str(clinic_id))
        .execute()
    )
    if hasattr(res, "error") and res.error:
        raise RuntimeError(f"Supabase delete failed: {res.error}")
