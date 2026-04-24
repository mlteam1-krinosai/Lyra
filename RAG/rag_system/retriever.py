"""
Layered retrieval with clinic + chat isolation and priority ordering.

Merge order: case_doc → plan → global (within each layer, order by vector similarity).
Deduplication is by normalized chunk text so the same passage does not appear twice.
"""

from __future__ import annotations

from typing import Any
from uuid import UUID

from .db import (
    match_clinic_knowledge,
    match_global_knowledge,
    match_global_knowledge_category,
    match_global_knowledge_uncategorized,
)
from .utils.embeddings import embed_query
from .categories import ALL_SENTINEL, CATEGORIES


def _dedupe_preserve_order(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Drop duplicate chunk texts; keep first occurrence (respects layer priority)."""
    seen: set[str] = set()
    out: list[dict[str, Any]] = []

    for row in items:
        text = (
            row.get("chunk_text")
            or row.get("text")
            or row.get("content")
            or ""
        ).strip().lower()

        if not text or text in seen:
            continue

        seen.add(text)
        out.append(row)

    return out





def _format_retrieval(rows: list[dict[str, Any]]) -> dict[str, Any]:
    """Normalize RPC rows into API shape: parallel chunks + metadata lists."""

    chunks: list[str] = []
    metadata: list[dict[str, Any]] = []

    for row in rows:
        text = (
            row.get("chunk_text")
            or row.get("text")
            or row.get("content")
            or ""
        )

        meta_dict = row.get("metadata") or {}

        chunks.append(text)

        metadata.append(
            {
                "id": row.get("id"),
                "source_type": row.get("source_type") or row.get("type") or meta_dict.get("type"),
                "source_id": row.get("source_id") or row.get("source") or meta_dict.get("source"),
                "category": meta_dict.get("category"),
                "clinic_id": row.get("clinic_id"),
                "chat_id": row.get("chat_id"),
                "similarity": row.get("similarity"),
            }
        )

    return {
        "chunks": chunks,
        "metadata": metadata,
    }


def rag_retrieve_routed(
    query: str,
    clinic_id: str,
    chat_id: str,
    active_categories: list[str],
    top_k: int = 5,
) -> dict[str, Any]:
    """
    Category-routed retrieval. Only executes global searches for the categories
    selected by the router LLM, preserving case_doc → plan priority above global.

    Args:
        query:             Raw user question.
        clinic_id:         Clinic UUID string.
        chat_id:           Chat UUID string.
        active_categories: List of True North OS folder IDs from route_query().
                           Pass [ALL_SENTINEL] to fall back to full global search.
        top_k:             Maximum total chunks to return.

    Returns:
        Same shape as rag_retrieve(): {"chunks": [...], "metadata": [...]}
    """
    q_emb = embed_query(query)
    need = max(1, top_k)
    merged: list[dict[str, Any]] = []

    # ── LAYER 1: CASE DOC (always searched; scoped to clinic + chat) ──────────
    print(f"\n\033[94m🔍 [Retrieval Phase] Starting chunk fetch for query...\033[0m")
    print(f"\033[94m  ▶ Searching [Case Doc] layer (Case/Chat specific)...\033[0m")
    case_rows = match_clinic_knowledge(q_emb, need, clinic_id, chat_id, "case_doc") or []
    if case_rows:
        print(f"\033[90m    ↳ Found {len(case_rows)} chunks.\033[0m")
    merged.extend(case_rows)
    merged = _dedupe_preserve_order(merged)
    if len(merged) >= need:
        return _format_retrieval(merged[:need])

    # ── LAYER 2: PLAN (always searched; scoped to clinic) ────────────────────
    remaining = need - len(merged)
    print(f"\033[94m  ▶ Searching [Plan] layer (Clinic specific)...\033[0m")
    plan_rows = match_clinic_knowledge(q_emb, remaining + 5, clinic_id, None, "plan") or []
    if plan_rows:
        print(f"\033[90m    ↳ Found {len(plan_rows)} chunks.\033[0m")
    merged.extend(plan_rows)
    merged = _dedupe_preserve_order(merged)
    if len(merged) >= need:
        return _format_retrieval(merged[:need])

    # ── LAYER 3: GLOBAL (category-filtered or full fallback) ─────────────────
    remaining = need - len(merged)
    is_all = (len(active_categories) == 1 and active_categories[0] == ALL_SENTINEL)

    if is_all:
        # Full fallback — same as original rag_retrieve global step
        print(f"\033[94m  ▶ Searching [Global] layer (Unfiltered fallback)...\033[0m")
        global_rows = match_global_knowledge(q_emb, remaining + 5) or []
        if global_rows:
            print(f"\033[90m    ↳ Found {len(global_rows)} chunks.\033[0m")
        merged.extend(global_rows)
        # Also pull uncategorized docs (legacy ingests without a category tag)
        uncategorized = match_global_knowledge_uncategorized(q_emb, remaining + 5) or []
        merged.extend(uncategorized)
    else:
        # Targeted search — only query the activated category namespaces
        n_cats = len(active_categories)
        per_cat = max(1, (remaining + n_cats - 1) // n_cats)  # ceiling division

        for cat_id in active_categories:
            print(f"\033[94m  ▶ Searching [Global: {cat_id}] folder...\033[0m")
            cat_rows = match_global_knowledge_category(q_emb, per_cat + 2, cat_id) or []
            if cat_rows:
                print(f"\033[90m    ↳ Found {len(cat_rows)} chunks in folder.\033[0m")
            merged.extend(cat_rows)

        # Always include uncategorized docs so legacy content stays reachable
        uncategorized = match_global_knowledge_uncategorized(q_emb, max(2, remaining // 2)) or []
        merged.extend(uncategorized)

    merged = _dedupe_preserve_order(merged)
    return _format_retrieval(merged[:need])