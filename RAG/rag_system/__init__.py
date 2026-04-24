"""
Production-oriented modular RAG: multi-layer knowledge (global / plan / case_doc)
with True North AOS category-routed global retrieval.

Public API (callable functions; FastAPI in main.py wraps these):

  ingest_global   — PDF folder → global chunks (clinic_id NULL), optional category tag
  ingest_plan     — PDF folder → plan chunks for one clinic
  ingest_case_doc — PDF folder → case chunks for one clinic + chat
  rag_retrieve_routed — category-filtered retrieval using active_categories from router
  route_query     — LLM-based query → list[category_id] router (llama-3.1-8b-instant)
  ai_chat         — LangGraph: router → retrieve → prompt → Groq → format

  CATEGORIES      — list of all True North OS category descriptors
  get_category_list_for_prompt — format categories for LLM prompt
"""

from .categories import CATEGORIES, get_category_list_for_prompt
from .db import (
    delete_all_clinic_knowledge,
    delete_case_doc_knowledge,
    delete_clinic_scoped_knowledge,
    delete_global_knowledge,
    delete_plan_knowledge,
)
from .graph import ai_chat
from .ingest import ingest_case_doc, ingest_global, ingest_plan
from .retriever import rag_retrieve_routed
from .router import route_query

__all__ = [
    # Ingestion
    "ingest_global",
    "ingest_plan",
    "ingest_case_doc",
    # Retrieval
    "rag_retrieve_routed",
    # Router
    "route_query",
    # Chat
    "ai_chat",
    # Cleanup
    "delete_all_clinic_knowledge",
    "delete_global_knowledge",
    "delete_plan_knowledge",
    "delete_case_doc_knowledge",
    "delete_clinic_scoped_knowledge",
    # Category registry
    "CATEGORIES",
    "get_category_list_for_prompt",
]
