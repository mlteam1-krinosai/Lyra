"""
LLM-based query router for True North AOS category-filtered retrieval.

route_query(query) → list[str]
  - Calls Groq with llama-3.1-8b-instant (fast, cheap, sufficient for classification)
  - Returns a list of active category IDs from GLOBAL_CATEGORY_IDS
  - Returns [ALL_SENTINEL] if router fails, times out, or query is general
  - Never returns an empty list — the retriever always gets a valid instruction

The router does NOT search the vector DB; it only decides which categories the
retrieval node should activate. This keeps routing latency under ~200ms.
"""

from __future__ import annotations

import json
import logging
import os

from groq import Groq

from .categories import ALL_SENTINEL, GLOBAL_CATEGORY_IDS, get_category_list_for_prompt

logger = logging.getLogger(__name__)

# ── Router model — fast/cheap small model, not the main answer model ──────────
ROUTER_MODEL = "llama-3.1-8b-instant"

ROUTER_PROMPT_TEMPLATE = """\
You are a highly accurate query router for the True North Administrative Operating System (AOS).
Analyze the user's query and determine which specific operational document categories contain \
the relevant workflows, SOPs, or specifications.

Categories:
{category_list}

Return ONLY a JSON array of exact category IDs.
Example: ["Verification OS", "Appeals OS"]
Rules:
- Be selective — only pick categories that are clearly relevant.
- If the query spans multiple operational areas, include all applicable categories.
- If the query is general and does not clearly match any specific folder, output ["ALL"].
  This signals the retriever to search across the entire knowledge base.
- Never return an empty array.
- Do not include any explanation, only the JSON array.

User Question: {query}\
"""


def _parse_router_response(raw: str) -> list[str]:
    """
    Extract the JSON array from the LLM response.

    Returns validated category IDs. Accepts the ALL sentinel directly.
    Falls back to [ALL_SENTINEL] on any parse/validation failure.
    """
    raw = raw.strip()
    # Strip markdown code fences if the model wraps output
    if raw.startswith("```"):
        raw = raw.split("```")[1].strip()
        if raw.lower().startswith("json"):
            raw = raw[4:].strip()

    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError:
        logger.warning("Router: could not parse JSON from response: %r", raw)
        return [ALL_SENTINEL]

    if not isinstance(parsed, list):
        logger.warning("Router: expected list, got %r", type(parsed))
        return [ALL_SENTINEL]

    # Case-insensitive match for ALL sentinel
    if any(str(item).upper() == ALL_SENTINEL for item in parsed):
        return [ALL_SENTINEL]

    # Keep only valid known category IDs; warn on unknowns
    valid: list[str] = []
    for item in parsed:
        if item in GLOBAL_CATEGORY_IDS:
            valid.append(item)
        else:
            logger.warning("Router: unknown category ID '%s' — ignored", item)

    if not valid:
        logger.warning("Router: no valid categories after filtering — defaulting to ALL")
        return [ALL_SENTINEL]

    return valid


def route_query(query: str) -> list[str]:
    """
    Classify the user query into relevant True North AOS category IDs.

    Returns:
        list[str]: One or more category IDs from GLOBAL_CATEGORY_IDS,
                   or [ALL_SENTINEL] to signal a full-search fallback.

    Never raises — any error results in [ALL_SENTINEL] so retrieval always proceeds.
    """
    if not query or not query.strip():
        return [ALL_SENTINEL]

    prompt = ROUTER_PROMPT_TEMPLATE.format(
        category_list=get_category_list_for_prompt(),
        query=query.strip(),
    )

    try:
        client = Groq(api_key=os.environ.get("GROQ_API_KEY"))
        response = client.chat.completions.create(
            model=ROUTER_MODEL,
            messages=[{"role": "user", "content": prompt}],
            temperature=0,       # deterministic classification
            max_tokens=128,      # category list is short; cap response
        )
        raw = response.choices[0].message.content or ""
        result = _parse_router_response(raw)
        logger.info("Router: query=%r → categories=%r", query[:80], result)
        print(f"\n\033[92m🚀 RAG ROUTER DECISION:\033[0m\nQuery: {query}\nSelected Folders: {result}\n"); return result

    except Exception as exc:  # noqa: BLE001
        logger.error("Router: LLM call failed (%s) — defaulting to ALL", exc)
        return [ALL_SENTINEL]
