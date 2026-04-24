"""
True North Administrative Operating System (AOS) — Category Registry.

CATEGORIES is the single source of truth for all document folders in the
global knowledge base. Each entry maps to a physical upload folder.

  id          → stored in metadata->>'category' in global_knowledge table
  label       → human-readable name for admin UI / logging
  description → fed to the router LLM so it understands what lives in each folder
  scope       → "global" (shared across all clinics) | "clinic" | "chat"

Admin uploads docs to a category via:
  POST /ingest/global  { category: "<id>", files: [...] }

If no category is supplied, documents fall into the catch-all "uncategorized" bucket,
which is always searched (treated as part of the ALL fallback).
"""

from __future__ import annotations

from typing import TypedDict


class Category(TypedDict):
    id: str
    label: str
    description: str
    scope: str  # "global" | "clinic" | "chat"


# ── All True North AOS global OS folders ─────────────────────────────────────
CATEGORIES: list[Category] = [
    {
        "id": "Verification OS",
        "label": "Verification OS",
        "description": (
            "Benefit confirmation, eligibility, and prevention of denials. "
            "Includes lifecycle workflows (T16), forms/scripts (T01, T02, T05), "
            "guidelines (T03, T04, T06), and training/QA audits (T18, T19, T20-T23)."
        ),
        "scope": "global",
    },
    {
        "id": "Billing OS",
        "label": "Billing OS",
        "description": (
            "Canonical model for clean claim creation. "
            "Includes architecture (T26, T83-T86, T88), operational modules "
            "(T07, T29, T32, T34, T39, T81), procedure templates (T70-T76, T87), "
            "and leadership playbooks/QA (T27, T35, T47, T59, T67)."
        ),
        "scope": "global",
    },
    {
        "id": "Payment Posting OS",
        "label": "Payment Posting OS",
        "description": (
            "Financial accuracy and deposit reconciliation. "
            "Includes daily ops (T91, T92), technical claim matching/allocation logic "
            "(T93, T94), and reconciliation reporting (T10, T96, T97)."
        ),
        "scope": "global",
    },
    {
        "id": "Appeals OS",
        "label": "Appeals OS",
        "description": (
            "System for resolving underpaid/denied claims. "
            "Includes master strategy (T100, T101, T104), templates by class (T102, T106), "
            "and specialty matrices like OMS (T112, T113)."
        ),
        "scope": "global",
    },
    {
        "id": "Analytics OS",
        "label": "Analytics OS",
        "description": (
            "Intelligence layer for tracking performance KPIs. "
            "Includes Lyra Execution Addendum, dashboard definitions (T50), "
            "and the master analytics sheet (T61)."
        ),
        "scope": "global",
    },
    {
        "id": "EOD OS",
        "label": "EOD OS",
        "description": "Daily financial balancing and operational closure.",
        "scope": "global",
    },
    {
        "id": "Front Office OS",
        "label": "Front Office OS",
        "description": "Standardizes patient intake and scheduling.",
        "scope": "global",
    },
    {
        "id": "Credentialing OS",
        "label": "Credentialing OS",
        "description": "Manages provider enrollment with payers.",
        "scope": "global",
    },
]

# ── Convenience helpers ────────────────────────────────────────────────────────

# Valid global category IDs (used for validation + router parsing)
GLOBAL_CATEGORY_IDS: set[str] = {c["id"] for c in CATEGORIES if c["scope"] == "global"}

# Sentinel returned by the router when all categories should be searched
ALL_SENTINEL = "ALL"


def get_category_by_id(category_id: str) -> Category | None:
    """Look up a category by its ID. Returns None if not found."""
    for cat in CATEGORIES:
        if cat["id"] == category_id:
            return cat
    return None


def get_category_list_for_prompt() -> str:
    """
    Format global categories as a numbered list for the router LLM prompt.

    Example output:
        1. [Verification OS] — Protocols for insurance benefit confirmation ...
        2. [Billing OS] — Claim creation workflows ...
    """
    lines: list[str] = []
    for i, cat in enumerate(CATEGORIES, start=1):
        lines.append(f'{i}. ["{cat["id"]}"] — {cat["description"]}')
    return "\n".join(lines)
