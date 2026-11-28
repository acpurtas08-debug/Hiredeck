"""Kleine lokale Einstellungen (data/settings.json): Demo-Modus, letzter Kontakt der Chrome-Erweiterung."""
import json
import threading

from config import DATA_DIR

PATH = DATA_DIR / "settings.json"
_lock = threading.Lock()

# Platzhalter für den Demo-Modus (Präsentation/Video): ersetzt Kontaktdaten überall
DEMO_PERSONAL = {"email": "celal.demo@example.com", "phone": "+41 00 000 00 00", "address": "Musterstrasse 1", "linkedin": ""}


def load() -> dict:
    try:
        return json.loads(PATH.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return {}


def update(**kw) -> dict:
    with _lock:
        s = load()
        s.update(kw)
        PATH.write_text(json.dumps(s, ensure_ascii=False), encoding="utf-8")
        return s


def demo_mode() -> bool:
    return bool(load().get("demo_mode"))


def mask_personal(personal: dict) -> dict:
    """Kontaktdaten durch Platzhalter ersetzen, wenn der Demo-Modus aktiv ist (Name bleibt)."""
    if not demo_mode():
        return personal
    return {**personal, "email": DEMO_PERSONAL["email"], "phone": DEMO_PERSONAL["phone"], "address": DEMO_PERSONAL["address"]}
