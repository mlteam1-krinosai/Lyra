"""
Groq LLaMA client for grounded answers.

Uses chat.completions with temperature=0 for reproducible, factual-style output.
UNKNOWN_PHRASE must stay in sync with graph.node_formatter enforcement.
"""

from __future__ import annotations

import os

from dotenv import load_dotenv
from groq import Groq

load_dotenv()

# Default if GROQ_MODEL is unset (override in .env for other Llama variants)
DEFAULT_MODEL = "llama-3.1-8b-instant"
# Exact string returned when retrieval is empty or model must admit ignorance
UNKNOWN_PHRASE = "I don't know based on the provided documents"


def get_groq_client() -> Groq:
    """Instantiate Groq SDK with GROQ_API_KEY from environment."""
    api_key = os.environ.get("GROQ_API_KEY")
    if not api_key:
        raise RuntimeError("Set GROQ_API_KEY in the environment or .env file.")
    return Groq(api_key=api_key)


MAX_HISTORY_MESSAGES = 20  # 10 user/assistant turn pairs


def groq_chat_completion(
    system_prompt: str,
    user_prompt: str,
    history: list[dict[str, str]] | None = None,
) -> str:
    """
    Multi-turn chat: system + optional history turns + current user message.

    history items must be {"role": "user"|"assistant", "content": "..."}.
    Only the most recent MAX_HISTORY_MESSAGES are kept to stay within token limits.
    """
    model = os.environ.get("GROQ_MODEL", DEFAULT_MODEL)
    client = get_groq_client()

    messages: list[dict[str, str]] = [{"role": "system", "content": system_prompt}]

    if history:
        trimmed = history[-MAX_HISTORY_MESSAGES:]
        for turn in trimmed:
            role = turn.get("role", "")
            content = turn.get("content", "")
            if role in ("user", "assistant") and content:
                messages.append({"role": role, "content": content})

    messages.append({"role": "user", "content": user_prompt})

    resp = client.chat.completions.create(
        model=model,
        temperature=0,
        messages=messages,
    )
    choice = resp.choices[0].message.content
    return (choice or "").strip()
