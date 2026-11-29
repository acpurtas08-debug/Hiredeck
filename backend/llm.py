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

import runs
from config import (
    GEMINI_API_KEY,
    GEMINI_FALLBACK_MODEL,
    GEMINI_FAST_RPM,
    GEMINI_MODEL,
    GEMINI_RPM,
    GEMINI_TIMEOUT_S,
    LLM_CACHE_DIR,
)

PROMPTS_DIR = Path(__file__).resolve().parent / "prompts"


class LLMError(RuntimeError):
    pass


_lock = threading.Lock()
_last_call: dict[str, float] = {}  # pro Modell eigenes Limit
_client = None


def _get_client():
    global _client
    if not GEMINI_API_KEY:
        raise LLMError("GEMINI_API_KEY fehlt in .env")
    if not GEMINI_MODEL:
        raise LLMError("GEMINI_MODEL fehlt in .env")
    if _client is None:
        from google import genai
        from google.genai import types

        # Timeout in ms: hängende Anfragen brechen ab und laufen in den Retry
        _client = genai.Client(
            api_key=GEMINI_API_KEY,
            http_options=types.HttpOptions(timeout=GEMINI_TIMEOUT_S * 1000),
        )
    return _client


def _throttle(model: str, wait_for_slot: bool = True) -> None:
    """Hält pro Modell den Mindestabstand zwischen Requests ein (Free-Tier-Limits gelten je Modell).
    wait_for_slot=False: Vorrang (Live-Interviewer) – nicht warten, nur den Aufruf vermerken."""
    rpm = GEMINI_FAST_RPM if model == GEMINI_FALLBACK_MODEL else GEMINI_RPM
    min_interval = 60.0 / max(rpm, 1)
    while True:
        with _lock:
            now = time.monotonic()
            wait = _last_call.get(model, 0.0) + min_interval - now
            if wait <= 0 or not wait_for_slot:
                _last_call[model] = now
                return
        time.sleep(min(wait, 0.5))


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
    fast: bool = False,
    label: str = "",
    agent: str = "Gemini",
) -> Any:
    """Schickt einen Prompt an Gemini. Gibt str zurück, bei json_mode ein dict/list.

    fast=True: zuerst das schnelle Modell (GEMINI_FALLBACK_MODEL), z. B. für Massen-Scoring.
    label: erscheint als Live-Schritt im laufenden Agent-Run (z. B. "Plane 7 Interviewphasen").
    """
    if label and runs.current():
        with runs.step(label, kind="think", agent=agent) as st:
            result = _generate(prompt, system, json_mode, temperature, use_cache, max_retries, fast)
            st.done(_LAST_INFO.get("info", ""))
            return result
    return _generate(prompt, system, json_mode, temperature, use_cache, max_retries, fast)


_LAST_INFO: dict = {}
_blocked: dict[str, float] = {}  # Modell -> gesperrt bis (Zeitstempel): Tageslimit / Minutenlimit


def _models(fast: bool) -> list[str]:
    """Reihenfolge der Modelle; Modelle mit erschöpftem Kontingent werden übersprungen."""
    models = [GEMINI_MODEL] + ([GEMINI_FALLBACK_MODEL] if GEMINI_FALLBACK_MODEL else [])
    if fast:
        models.reverse()
    now = time.time()
    usable = [m for m in models if _blocked.get(m, 0) <= now]
    return usable or models


def _note_error(model: str, msg: str) -> None:
    """429 auswerten: Tageskontingent (Free Tier z. B. 20/Tag) -> Modell 3 h meiden, sonst kurz."""
    if "429" in msg or "RESOURCE_EXHAUSTED" in msg:
        daily = "PerDay" in msg or "per day" in msg.lower() or "free_tier_requests" in msg
        _blocked[model] = time.time() + (3 * 3600 if daily else 20)


def _generate(prompt, system, json_mode, temperature, use_cache, max_retries, fast) -> Any:
    client = _get_client()
    from google.genai import types

    key = hashlib.sha256(
        json.dumps([GEMINI_MODEL, system, prompt, json_mode, temperature, fast]).encode()
    ).hexdigest()
    cache_file = _cache_path(key)
    if use_cache and cache_file.exists():
        _LAST_INFO["info"] = "aus Cache"
        return json.loads(cache_file.read_text(encoding="utf-8"))["result"]

    config = types.GenerateContentConfig(
        system_instruction=system,
        temperature=temperature,
        response_mime_type="application/json" if json_mode else None,
    )

    # Abwechselnd Haupt- und Ausweichmodell: bei Überlastung sofort umschalten
    delay = 2.0
    last_err: Exception | None = None
    for attempt in range(max_retries):
        models = _models(fast)
        model = models[attempt % len(models)]
        _throttle(model)
        try:
            resp = client.models.generate_content(
                model=model, contents=prompt, config=config
            )
            text = resp.text or ""
            _LAST_INFO["info"] = model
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
            _note_error(model, msg)
            retryable = any(
                c in msg
                for c in ("429", "500", "502", "503", "504", "RESOURCE_EXHAUSTED", "UNAVAILABLE", "timed out", "Timeout")
            )
            if not retryable:
                raise LLMError(msg) from e
        if len(models) > 1 and attempt % len(models) == 0:
            continue  # Ausweichmodell direkt ohne Wartezeit probieren
        time.sleep(delay)
        delay = min(delay * 2, 60)
    raise LLMError(f"Gemini nach {max_retries} Versuchen fehlgeschlagen: {last_err}")


def generate_stream(prompt: str, system: str | None = None, temperature: float = 0.7, fast: bool = True,
                    max_retries: int = 4):
    """Streamt die Antwort als Textstücke (für den Interviewer: erster Satz wird schon gesprochen,
    während der Rest noch entsteht). Fallback aufs andere Modell nur, solange noch nichts gesendet wurde."""
    client = _get_client()
    from google.genai import types

    config = types.GenerateContentConfig(system_instruction=system, temperature=temperature)
    last_err: Exception | None = None
    for attempt in range(max_retries):
        models = _models(fast)
        model = models[attempt % len(models)]
        _throttle(model, wait_for_slot=attempt > 0)  # erster Versuch mit Vorrang: Latenz zählt
        started = False
        try:
            for chunk in client.models.generate_content_stream(model=model, contents=prompt, config=config):
                text = chunk.text or ""
                if text:
                    started = True
                    yield text
            return
        except Exception as e:  # noqa: BLE001
            if started:
                raise LLMError(f"Stream abgebrochen: {e}") from e
            last_err = e
            _note_error(model, str(e))
            if attempt % len(models) != 0 or len(models) == 1:
                time.sleep(1.5)
    raise LLMError(f"Gemini-Stream fehlgeschlagen: {last_err}")


def status() -> dict:
    return {
        "key_set": bool(GEMINI_API_KEY),
        "model": GEMINI_MODEL or None,
        "fallback_model": GEMINI_FALLBACK_MODEL or None,
        "rpm": GEMINI_RPM,
        "blocked": {m: round(t - time.time()) for m, t in _blocked.items() if t > time.time()},
    }
