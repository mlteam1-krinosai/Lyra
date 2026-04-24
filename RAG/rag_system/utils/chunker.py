"""
Token-based text chunking with overlap.

Uses tiktoken (cl100k_base) so chunk boundaries align with tokenizer-style tokens,
not raw character counts — closer to "500 tokens" as a semantic unit.
"""

from __future__ import annotations

import tiktoken


def chunk_text(
    text: str,
    max_tokens: int = 500,
    overlap_tokens: int = 50,
    encoding_name: str = "cl100k_base",
) -> list[str]:
    """
    Split text into chunks of approximately `max_tokens` with `overlap_tokens` overlap.

    Sliding window: each step advances by (max_tokens - overlap_tokens) tokens
    so neighboring chunks share context for retrieval continuity.
    """
    if not text.strip():
        return []

    enc = tiktoken.get_encoding(encoding_name)
    tokens = enc.encode(text)
    if not tokens:
        return []

    # Prevent infinite loop if overlap is misconfigured relative to max_tokens
    if overlap_tokens >= max_tokens:
        overlap_tokens = max(0, max_tokens // 5)

    chunks: list[str] = []
    start = 0
    step = max(1, max_tokens - overlap_tokens)

    while start < len(tokens):
        end = min(start + max_tokens, len(tokens))
        chunk_tokens = tokens[start:end]
        decoded = enc.decode(chunk_tokens).strip()
        if decoded:
            chunks.append(decoded)
        if end >= len(tokens):
            break
        start += step

    return chunks
