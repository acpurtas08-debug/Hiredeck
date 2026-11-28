"""Gemeinsamer Gemini-Client für alle Agenten.

- Drosselung (GEMINI_RPM Requests/Minute, Free Tier)
- Retries mit exponentiellem Backoff bei 429/5xx
- JSON-Mode
- Datei-Cache in data/llm_cache (gleicher Prompt -> keine neue Anfrage)
"""
from __future__ import annotations

import hashlib
import json
import threading
import time
from pathlib import Path
from typing import Any

from config import GEMINI_API_KEY, GEMINI_MODEL, GEMINI_RPM, LLM_CACHE_DIR

PROMPTS_DIR = Path(__file__).resolve().parent / "prompts"


class LLMError(RuntimeError):
    pass


_lock = threading.Lock()
_last_call = 0.0
_client = None


def _get_client():
    global _client
    if not GEMINI_API_KEY:
        raise LLMError("GEMINI_API_KEY fehlt in .env")
    if not GEMINI_MODEL:
        raise LLMError("GEMINI_MODEL fehlt in .env")
    if _client is None:
        from google import genai

        _client = genai.Client(api_key=GEMINI_API_KEY)
    return _client


def _throttle() -> None:
    global _last_call
    min_interval = 60.0 / max(GEMINI_RPM, 1)
    with _lock:
        wait = _last_call + min_interval - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        _last_call = time.monotonic()


def load_prompt(name: str) -> str:
    """Lädt backend/prompts/<name>.md"""
    return (PROMPTS_DIR / f"{name}.md").read_text(encoding="utf-8")


def _cache_path(key: str) -> Path:
    LLM_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    return LLM_CACHE_DIR / f"{key}.json"


def generate(
    prompt: str,
    system: str | None = None,
    json_mode: bool = False,
    temperature: float = 0.7,
    use_cache: bool = True,
    max_retries: int = 5,
) -> Any:
    """Schickt einen Prompt an Gemini. Gibt str zurück, bei json_mode ein dict/list."""
    client = _get_client()
    from google.genai import types

    key = hashlib.sha256(
        json.dumps([GEMINI_MODEL, system, prompt, json_mode, temperature]).encode()
    ).hexdigest()
    cache_file = _cache_path(key)
    if use_cache and cache_file.exists():
        return json.loads(cache_file.read_text(encoding="utf-8"))["result"]

    config = types.GenerateContentConfig(
        system_instruction=system,
        temperature=temperature,
        response_mime_type="application/json" if json_mode else None,
    )

    delay = 2.0
    last_err: Exception | None = None
    for attempt in range(max_retries):
        _throttle()
        try:
            resp = client.models.generate_content(
                model=GEMINI_MODEL, contents=prompt, config=config
            )
            text = resp.text or ""
            result: Any = json.loads(text) if json_mode else text
            if use_cache:
                cache_file.write_text(
                    json.dumps({"result": result}, ensure_ascii=False), encoding="utf-8"
                )
            return result
        except json.JSONDecodeError as e:
            last_err = e  # Modell hat kein valides JSON geliefert -> erneut versuchen
        except Exception as e:  # noqa: BLE001
            last_err = e
            msg = str(e)
            retryable = any(c in msg for c in ("429", "500", "502", "503", "504", "RESOURCE_EXHAUSTED", "UNAVAILABLE"))
            if not retryable:
                raise LLMError(msg) from e
        time.sleep(delay)
        delay = min(delay * 2, 60)
    raise LLMError(f"Gemini nach {max_retries} Versuchen fehlgeschlagen: {last_err}")


def status() -> dict:
    return {
        "key_set": bool(GEMINI_API_KEY),
        "model": GEMINI_MODEL or None,
        "rpm": GEMINI_RPM,
    }
