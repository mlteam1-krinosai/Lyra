"""Load text from PDF files (non-recursive folder listing for ingest)."""

from __future__ import annotations

from pathlib import Path

from pypdf import PdfReader


def load_pdf_text(file_path: str | Path) -> str:
    """
    Extract plain text from a PDF file.

    Uses pypdf Page.extract_text() per page; pages are joined with blank lines.
    """
    path = Path(file_path)
    if not path.is_file():
        raise FileNotFoundError(f"PDF not found: {path}")

    reader = PdfReader(str(path))
    parts: list[str] = []
    for page in reader.pages:
        t = page.extract_text()
        if t:
            parts.append(t)
    return "\n\n".join(parts).strip()


def list_pdfs(folder: str | Path) -> list[Path]:
    """
    Return sorted PDF paths under a folder (non-recursive).

    Subfolders are ignored; only `*.pdf` files directly in `folder` are ingested.
    """
    root = Path(folder)
    if not root.is_dir():
        raise NotADirectoryError(f"Not a directory: {root}")
    return sorted(p for p in root.iterdir() if p.suffix.lower() == ".pdf")
