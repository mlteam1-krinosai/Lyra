"""
Tests for the True North AOS category router and routed retriever.

Test tiers:
  - Unit  (pytest -m unit)      — no network, Groq/Supabase mocked
  - Integration (pytest -m integration) — requires GROQ_API_KEY (+ SUPABASE_* for db tests)

Run all unit tests (fast, no credentials needed):
    cd RAG && pytest -m unit -v

Run integration tests (needs real keys):
    cd RAG && pytest -m integration -v

Run everything:
    cd RAG && pytest -v
"""

from __future__ import annotations

import uuid
from unittest.mock import patch

import pytest
from dotenv import load_dotenv
from pathlib import Path

ROOT = Path(__file__).resolve().parent
load_dotenv(ROOT / ".env")

import os

def _has_groq() -> bool:
    return bool(os.environ.get("GROQ_API_KEY"))

def _has_supabase() -> bool:
    return bool(os.environ.get("SUPABASE_URL") and os.environ.get("SUPABASE_SERVICE_KEY"))


# =============================================================================
# CATEGORY REGISTRY  — pure Python, zero network
# =============================================================================

@pytest.mark.unit
def test_categories_registry_integrity():
    """Every category entry must have id, label, description, and scope."""
    from rag_system.categories import CATEGORIES, GLOBAL_CATEGORY_IDS

    required_keys = {"id", "label", "description", "scope"}
    for cat in CATEGORIES:
        missing = required_keys - cat.keys()
        assert not missing, f"Category {cat.get('id')!r} is missing keys: {missing}"
        assert cat["id"].strip(), f"Category has a blank id: {cat}"
        assert cat["description"].strip(), \
            f"Category {cat['id']!r} has an empty description"

    global_cats = [c for c in CATEGORIES if c["scope"] == "global"]
    assert len(global_cats) == len(GLOBAL_CATEGORY_IDS), \
        "GLOBAL_CATEGORY_IDS count must equal number of global-scoped CATEGORIES entries"


@pytest.mark.unit
def test_expected_true_north_folders_present():
    """All 8 expected True North OS folder IDs must exist in the registry."""
    from rag_system.categories import GLOBAL_CATEGORY_IDS

    expected = {
        "Verification OS",
        "Billing OS",
        "Payment Posting OS",
        "Appeals OS",
        "Analytics OS",
        "EOD OS",
        "Front Office OS",
        "Credentialing OS",
    }
    assert expected == GLOBAL_CATEGORY_IDS, \
        f"Registry mismatch.\nMissing: {expected - GLOBAL_CATEGORY_IDS}\nExtra: {GLOBAL_CATEGORY_IDS - expected}"


@pytest.mark.unit
def test_get_category_list_for_prompt_format():
    """Prompt helper must produce exactly one line per global category."""
    from rag_system.categories import CATEGORIES, get_category_list_for_prompt

    prompt = get_category_list_for_prompt()
    lines = [l for l in prompt.splitlines() if l.strip()]
    global_count = sum(1 for c in CATEGORIES if c["scope"] == "global")

    assert len(lines) == global_count, \
        f"Expected {global_count} lines in prompt, got {len(lines)}"

    for cat in CATEGORIES:
        if cat["scope"] == "global":
            assert cat["id"] in prompt, \
                f"Category ID '{cat['id']}' is missing from the router prompt block"


# =============================================================================
# ROUTER — response parser (pure Python, zero network)
# =============================================================================

@pytest.mark.unit
@pytest.mark.parametrize("raw", [
    "Sorry, I cannot determine the categories.",
    "```json\nnot valid json\n```",
    "",
    "null",
    "{}",
    "[]",
])
def test_router_parse_bad_json_returns_all_sentinel(raw):
    """Any unparseable or empty LLM output must map to [ALL_SENTINEL]."""
    from rag_system.router import _parse_router_response
    from rag_system.categories import ALL_SENTINEL

    result = _parse_router_response(raw)
    assert result == [ALL_SENTINEL], \
        f"Expected [ALL_SENTINEL] for input {raw!r}, got {result}"


@pytest.mark.unit
def test_router_parse_accepts_all_sentinel_string():
    """If the LLM outputs ["ALL"], it must be returned as-is."""
    from rag_system.router import _parse_router_response
    from rag_system.categories import ALL_SENTINEL

    assert _parse_router_response('["ALL"]') == [ALL_SENTINEL]
    assert _parse_router_response('["all"]') == [ALL_SENTINEL]  # case-insensitive


@pytest.mark.unit
def test_router_parse_strips_unknown_ids_keeps_valid():
    """Unknown IDs in an otherwise valid array are dropped; valid ones are kept."""
    from rag_system.router import _parse_router_response
    from rag_system.categories import ALL_SENTINEL

    raw = '["Billing OS", "FAKE_CATEGORY_XYZ", "Appeals OS"]'
    result = _parse_router_response(raw)

    assert "Billing OS" in result
    assert "Appeals OS" in result
    assert "FAKE_CATEGORY_XYZ" not in result
    assert ALL_SENTINEL not in result


@pytest.mark.unit
def test_router_parse_strips_markdown_fences():
    """Output wrapped in ```json fences should still parse correctly."""
    from rag_system.router import _parse_router_response

    raw = '```json\n["Verification OS", "Billing OS"]\n```'
    result = _parse_router_response(raw)
    assert "Verification OS" in result
    assert "Billing OS" in result


@pytest.mark.unit
def test_router_fallback_on_llm_exception():
    """Any exception from Groq must be caught; route_query returns [ALL_SENTINEL]."""
    from rag_system.router import route_query
    from rag_system.categories import ALL_SENTINEL

    with patch("rag_system.router.Groq", side_effect=Exception("connection refused")):
        result = route_query("What is the OMS appeal process?")

    assert result == [ALL_SENTINEL], \
        f"Expected fallback to ALL_SENTINEL on exception, got {result}"


@pytest.mark.unit
def test_router_empty_query_returns_all_sentinel():
    """Blank query should skip the LLM call and return [ALL_SENTINEL]."""
    from rag_system.router import route_query
    from rag_system.categories import ALL_SENTINEL

    for q in ["", "   ", "\n"]:
        result = route_query(q)
        assert result == [ALL_SENTINEL], \
            f"Expected ALL_SENTINEL for blank query {q!r}, got {result}"


# =============================================================================
# ROUTED RETRIEVER — unit tests, Supabase mocked
# =============================================================================

@pytest.mark.unit
def test_routed_retriever_only_calls_active_categories():
    """Only the router-selected global categories should be queried in Supabase."""
    from rag_system.retriever import rag_retrieve_routed

    fake_emb = [0.0] * 384
    queried_categories: list[str] = []

    def spy_category_match(q_emb, match_count, category):
        queried_categories.append(category)
        return []

    with (
        patch("rag_system.retriever.embed_query", return_value=fake_emb),
        patch("rag_system.retriever.match_clinic_knowledge", return_value=[]),
        patch("rag_system.retriever.match_global_knowledge_category",
              side_effect=spy_category_match),
        patch("rag_system.retriever.match_global_knowledge_uncategorized", return_value=[]),
    ):
        rag_retrieve_routed(
            query="denied OMS claim",
            clinic_id=str(uuid.uuid4()),
            chat_id=str(uuid.uuid4()),
            active_categories=["Appeals OS"],
            top_k=5,
        )

    assert queried_categories == ["Appeals OS"], \
        f"Expected only ['Appeals OS'] to be searched globally, got {queried_categories}"


@pytest.mark.unit
def test_routed_retriever_multi_category_calls_each():
    """Multiple active categories must each trigger a separate global search."""
    from rag_system.retriever import rag_retrieve_routed

    fake_emb = [0.0] * 384
    queried_categories: list[str] = []

    def spy_category_match(q_emb, match_count, category):
        queried_categories.append(category)
        return []

    with (
        patch("rag_system.retriever.embed_query", return_value=fake_emb),
        patch("rag_system.retriever.match_clinic_knowledge", return_value=[]),
        patch("rag_system.retriever.match_global_knowledge_category",
              side_effect=spy_category_match),
        patch("rag_system.retriever.match_global_knowledge_uncategorized", return_value=[]),
    ):
        rag_retrieve_routed(
            query="billing and appeals question",
            clinic_id=str(uuid.uuid4()),
            chat_id=str(uuid.uuid4()),
            active_categories=["Billing OS", "Appeals OS"],
            top_k=8,
        )

    assert set(queried_categories) == {"Billing OS", "Appeals OS"}, \
        f"Expected both Billing OS and Appeals OS, got {queried_categories}"


@pytest.mark.unit
def test_routed_retriever_all_sentinel_uses_full_global():
    """ALL sentinel must invoke match_global_knowledge (not category search)."""
    from rag_system.retriever import rag_retrieve_routed
    from rag_system.categories import ALL_SENTINEL

    fake_emb = [0.0] * 384
    full_global_calls = []
    category_calls = []

    with (
        patch("rag_system.retriever.embed_query", return_value=fake_emb),
        patch("rag_system.retriever.match_clinic_knowledge", return_value=[]),
        patch("rag_system.retriever.match_global_knowledge",
              side_effect=lambda *a, **kw: full_global_calls.append(1) or []),
        patch("rag_system.retriever.match_global_knowledge_category",
              side_effect=lambda *a, **kw: category_calls.append(1) or []),
        patch("rag_system.retriever.match_global_knowledge_uncategorized", return_value=[]),
    ):
        rag_retrieve_routed(
            query="general question",
            clinic_id=str(uuid.uuid4()),
            chat_id=str(uuid.uuid4()),
            active_categories=[ALL_SENTINEL],
            top_k=5,
        )

    assert full_global_calls, "match_global_knowledge should be called for ALL fallback"
    assert not category_calls, "match_global_knowledge_category must NOT be called for ALL"


@pytest.mark.unit
def test_routed_retriever_always_searches_case_doc_and_plan():
    """case_doc and plan layers must be searched on every call, regardless of categories."""
    from rag_system.retriever import rag_retrieve_routed

    fake_emb = [0.0] * 384
    source_types_searched: list[str] = []

    def spy_clinic(q_emb, match_count, clinic_id, chat_id, source_type):
        source_types_searched.append(source_type)
        return []

    with (
        patch("rag_system.retriever.embed_query", return_value=fake_emb),
        patch("rag_system.retriever.match_clinic_knowledge", side_effect=spy_clinic),
        patch("rag_system.retriever.match_global_knowledge_category", return_value=[]),
        patch("rag_system.retriever.match_global_knowledge_uncategorized", return_value=[]),
    ):
        rag_retrieve_routed(
            query="any question",
            clinic_id=str(uuid.uuid4()),
            chat_id=str(uuid.uuid4()),
            active_categories=["Credentialing OS"],  # unrelated category
            top_k=5,
        )

    assert "case_doc" in source_types_searched, "case_doc must always be searched"
    assert "plan" in source_types_searched, "plan must always be searched"


@pytest.mark.unit
def test_routed_retriever_uncategorized_always_included():
    """Uncategorized docs must be fetched on every routed call as a safety net."""
    from rag_system.retriever import rag_retrieve_routed

    fake_emb = [0.0] * 384
    uncategorized_calls = []

    with (
        patch("rag_system.retriever.embed_query", return_value=fake_emb),
        patch("rag_system.retriever.match_clinic_knowledge", return_value=[]),
        patch("rag_system.retriever.match_global_knowledge_category", return_value=[]),
        patch("rag_system.retriever.match_global_knowledge_uncategorized",
              side_effect=lambda *a, **kw: uncategorized_calls.append(1) or []),
    ):
        rag_retrieve_routed(
            query="any question",
            clinic_id=str(uuid.uuid4()),
            chat_id=str(uuid.uuid4()),
            active_categories=["Analytics OS"],
            top_k=5,
        )

    assert uncategorized_calls, "Uncategorized docs must always be fetched"


# =============================================================================
# INTEGRATION — real Groq + Supabase (pytest -m integration)
# =============================================================================

@pytest.mark.integration
@pytest.mark.skipif(not _has_groq(), reason="GROQ_API_KEY not set")
@pytest.mark.parametrize("query,expected_categories", [
    ("How do I handle a denied OMS claim?",         ["Appeals OS"]),
    ("Walk me through the T92 daily posting SOP",   ["Payment Posting OS"]),
    ("What does the T01 verification script cover?", ["Verification OS"]),
    ("Explain the T26 billing architecture",         ["Billing OS"]),
    ("What KPIs are defined in T50?",                ["Analytics OS"]),
])
def test_route_query_live_groq(query, expected_categories):
    """Live Groq routing: correct OS folder(s) returned for specific T-code queries."""
    from rag_system.router import route_query
    from rag_system.categories import GLOBAL_CATEGORY_IDS, ALL_SENTINEL

    result = route_query(query)

    assert isinstance(result, list) and len(result) > 0, \
        f"Router returned empty for: {query!r}"

    for cat_id in result:
        assert cat_id in GLOBAL_CATEGORY_IDS or cat_id == ALL_SENTINEL, \
            f"Unknown category '{cat_id}' returned for: {query!r}"

    assert any(e in result for e in expected_categories), \
        f"Expected one of {expected_categories} for {query!r}, got {result}"


@pytest.mark.integration
@pytest.mark.skipif(
    not _has_supabase() or not _has_groq(),
    reason="SUPABASE_* and GROQ_API_KEY required",
)
def test_ai_chat_routed_pipeline_smoke():
    """Full pipeline smoke: router → routed retrieval → main LLM → answer."""
    from rag_system.graph import ai_chat

    out = ai_chat(
        "What is the step-by-step process for handling a denied OMS claim?",
        uuid.uuid4(),
        uuid.uuid4(),
    )
    assert "answer" in out
    assert isinstance(out["answer"], str) and len(out["answer"]) > 0
