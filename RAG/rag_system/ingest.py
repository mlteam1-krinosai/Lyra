"""
PDF ingestion for global, plan, and case-doc layers.

Pipeline per ingest: list PDFs → extract text → chunk → embed → build rows → insert_knowledge_rows.
Each PDF produces many rows (one per chunk). Global rows use clinic_id NULL; case_doc rows need chat_id.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any
from uuid import UUID

from .db import insert_global_rows, insert_clinic_rows
from .utils.chunker import chunk_text
from .utils.embeddings import embed_texts
from .utils.pdf_loader import list_pdfs, load_pdf_text
from .categories import GLOBAL_CATEGORY_IDS


def _build_rows(
    chunks: list[str],
    embeddings: list[list[float]],
    clinic_id: str | UUID | None,
    source_type: str,
    source_id: str,
    chat_id: str | UUID | None,
) -> list[dict[str, Any]]:
    """Map parallel chunks + vectors to Supabase row dicts (PostgREST column names)."""
    rows: list[dict[str, Any]] = []
    for text, emb in zip(chunks, embeddings):
        rows.append(
            {
                "text": text,
                "embedding": emb,
                "clinic_id": str(clinic_id) if clinic_id is not None else None,
                "source_type": source_type,
                "source_id": source_id,
                "chat_id": str(chat_id) if chat_id is not None else None,
            }
        )
    return rows


def ingest_global(folder_path: str, category: str | None = None) -> dict[str, Any]:
    """
    Ingest all PDFs from a folder as GLOBAL knowledge (clinic_id NULL).

    Args:
        folder_path: Path to folder containing PDFs.
        category:    Optional True North OS folder ID (e.g. "Billing OS").
                     Must match a valid id in GLOBAL_CATEGORY_IDS, or be None.
                     Stored in metadata->>'category' for router-filtered retrieval.

    Folder is non-recursive (only direct children); see list_pdfs.
    """
    # Validate category if supplied
    if category and category not in GLOBAL_CATEGORY_IDS:
        raise ValueError(
            f"Unknown category '{category}'. Valid IDs: {sorted(GLOBAL_CATEGORY_IDS)}"
        )
    folder = Path(folder_path)
    pdfs = list_pdfs(folder)
    documents_processed = 0
    all_chunks: list[tuple[str, str]] = []  # (pdf filename, chunk text)

    for pdf in pdfs:
        raw = load_pdf_text(pdf)
        if not raw:
            continue
        documents_processed += 1
        chunks = chunk_text(raw)
        for ch in chunks:
            all_chunks.append((pdf.name, ch))

    if not all_chunks:
        return {"status": "success", "documents_processed": 0, "chunks_created": 0}

    texts = [c[1] for c in all_chunks]
    embeddings = embed_texts(texts)

    rows: list[dict[str, Any]] = []
    for (src, text), emb in zip(all_chunks, embeddings):
        rows.extend(
            _build_rows(
                [text],
                [emb],
                clinic_id=None,
                source_type="global",
                source_id=src,
                chat_id=None,
            )
        )

    # convert to Lyra schema — include category if provided
    formatted_rows = [
        {
            "content": r["text"],
            "embedding": r["embedding"],
            "metadata": {
                "source": r["source_id"],
                "type": "global",
                **(  {"category": category} if category else {}  ),
            },
        }
        for r in rows
    ]

    insert_global_rows(formatted_rows)
    return {
        "status": "success",
        "documents_processed": documents_processed,
        "chunks_created": len(rows),
    }


def ingest_plan(folder_path: str, clinic_id: str | UUID) -> dict[str, Any]:
    """Ingest PDFs as PLAN (clinic-scoped) knowledge; chat_id is always NULL."""
    folder = Path(folder_path)
    pdfs = list_pdfs(folder)
    documents_processed = 0
    all_chunks: list[tuple[str, str]] = []

    for pdf in pdfs:
        raw = load_pdf_text(pdf)
        if not raw:
            continue
        documents_processed += 1
        chunks = chunk_text(raw)
        for ch in chunks:
            all_chunks.append((pdf.name, ch))

    if not all_chunks:
        return {"status": "success", "documents_processed": 0, "chunks_created": 0}

    texts = [c[1] for c in all_chunks]
    embeddings = embed_texts(texts)

    rows: list[dict[str, Any]] = []
    for (src, text), emb in zip(all_chunks, embeddings):
        rows.extend(
            _build_rows(
                [text],
                [emb],
                clinic_id=clinic_id,
                source_type="plan",
                source_id=src,
                chat_id=None,
            )
        )

    formatted_rows = [
        {
            "content": r["text"],
            "embedding": r["embedding"],
            "metadata": {
                "source": r["source_id"],
                "type": "plan",
                "clinic_id": r["clinic_id"]
            }
        }
        for r in rows
    ]

    insert_clinic_rows(formatted_rows)
    return {
        "status": "success",
        "documents_processed": documents_processed,
        "chunks_created": len(rows),
    }


def ingest_case_doc(folder_path: str, clinic_id: str | UUID, chat_id: str | UUID) -> dict[str, Any]:
    """
    Ingest PDFs as CASE-DOC knowledge (scoped to clinic + chat).

    Retrieval always filters case_doc by both clinic_id and chat_id so chats do not leak.
    """
    folder = Path(folder_path)
    pdfs = list_pdfs(folder)
    documents_processed = 0
    all_chunks: list[tuple[str, str]] = []

    for pdf in pdfs:
        raw = load_pdf_text(pdf)
        if not raw:
            continue
        documents_processed += 1
        chunks = chunk_text(raw)
        for ch in chunks:
            all_chunks.append((pdf.name, ch))

    if not all_chunks:
        return {"status": "success", "documents_processed": 0, "chunks_created": 0}

    texts = [c[1] for c in all_chunks]
    embeddings = embed_texts(texts)

    rows: list[dict[str, Any]] = []
    for (src, text), emb in zip(all_chunks, embeddings):
        rows.extend(
            _build_rows(
                [text],
                [emb],
                clinic_id=clinic_id,
                source_type="case_doc",
                source_id=src,
                chat_id=chat_id,
            )
        )

    formatted_rows = [
        {
            "content": r["text"],
            "embedding": r["embedding"],
            "metadata": {
                "source": r["source_id"],
                "type": "case_doc",
                "clinic_id": r["clinic_id"],
                "chat_id": r["chat_id"]
            }
        }
        for r in rows
    ]

    insert_clinic_rows(formatted_rows)
    return {
        "status": "success",
        "documents_processed": documents_processed,
        "chunks_created": len(rows),
    }
