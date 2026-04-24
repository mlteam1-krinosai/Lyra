"""
Utility helpers for PDF loading, chunking, and embeddings.

- pdf_loader: read .pdf text and list non-recursive directory PDFs
- chunker: tiktoken-based token windows (~500 tokens, overlap 50)
- embeddings: sentence-transformers MiniLM (384-d), L2-normalized for cosine search
"""
