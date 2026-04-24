"""
Sentence-transformers embedding wrapper (singleton model).

Embeddings are L2-normalized so cosine similarity in pgvector matches
semantic ranking used at query time.
"""

from __future__ import annotations

from functools import lru_cache

from sentence_transformers import SentenceTransformer

# Must match Supabase `vector(384)` and db.EMBEDDING_DIMENSION
EMBEDDING_MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"
EMBEDDING_DIM = 384


@lru_cache(maxsize=1)
def get_embedding_model() -> SentenceTransformer:
    """Load and cache the embedding model (avoid reloading on every request)."""
    return SentenceTransformer(EMBEDDING_MODEL_NAME)


def embed_texts(texts: list[str], batch_size: int = 32) -> list[list[float]]:
    """
    Embed many strings; returns list of 384-float lists.

    normalize_embeddings=True → unit vectors; cosine distance in DB aligns with dot product.
    """
    if not texts:
        return []
    model = get_embedding_model()
    vectors = model.encode(
        texts,
        batch_size=batch_size,
        show_progress_bar=False,
        normalize_embeddings=True,
    )
    return [v.tolist() for v in vectors]


def embed_query(text: str) -> list[float]:
    """Embed a single user query (retrieval entry point)."""
    return embed_texts([text])[0]
