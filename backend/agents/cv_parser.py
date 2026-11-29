"""CV-Parser: PDF -> Text -> strukturiertes Profil (JSON) per Gemini."""
from pathlib import Path

from pypdf import PdfReader

import llm

MAX_CHARS = 20000


def pdf_to_text(path: Path) -> str:
    reader = PdfReader(str(path))
    text = "\n".join(page.extract_text() or "" for page in reader.pages)
    return text.strip()


def parse_cv(path: Path) -> dict:
    text = pdf_to_text(path)
    if len(text) < 100:
        raise llm.LLMError("Aus dem PDF ließ sich kaum Text lesen (eingescanntes Bild?).")
    return llm.generate(
        f"Lebenslauf-Rohtext:\n\"\"\"\n{text[:MAX_CHARS]}\n\"\"\"",
        system=llm.load_prompt("cv_parser"), label="Extrahiere strukturiertes Profil aus dem Lebenslauf", agent="CV-Parser",
        json_mode=True,
        temperature=0.1,
    )
