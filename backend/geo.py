"""Koordinaten für die Kartenansicht im Stellen-Radar.

Häufige DACH-Städte sind fest hinterlegt (schnell, offline). Unbekannte Orte werden im Hintergrund
über OpenStreetMap Nominatim nachgeschlagen (kostenlos, max. 1 Anfrage/Sekunde) und zwischengespeichert.
Es werden nur Ortsnamen übertragen, keine persönlichen Daten.
"""
import json
import threading
import time

import requests

from config import DATA_DIR
from sources.common import norm

CACHE = DATA_DIR / "geo_cache.json"
CITIES = {
    "zurich": (47.3769, 8.5417), "zuerich": (47.3769, 8.5417), "genf": (46.2044, 6.1432), "geneve": (46.2044, 6.1432),
    "geneva": (46.2044, 6.1432), "basel": (47.5596, 7.5886), "bern": (46.948, 7.4474), "lausanne": (46.5197, 6.6323),
    "zug": (47.1662, 8.5155), "baar": (47.1963, 8.5295), "luzern": (47.0502, 8.3093), "lucerne": (47.0502, 8.3093),
    "st gallen": (47.4245, 9.3767), "lugano": (46.0037, 8.9511), "winterthur": (47.4988, 8.7237), "kusnacht": (47.3186, 8.5836),
    "pfaffikon": (47.2008, 8.7781), "schlieren": (47.3967, 8.4473), "wallisellen": (47.4149, 8.5966), "opfikon": (47.4319, 8.5733),
    "frankfurt": (50.1109, 8.6821), "frankfurt am main": (50.1109, 8.6821), "eschborn": (50.1436, 8.5712),
    "munchen": (48.1351, 11.582), "munich": (48.1351, 11.582), "muenchen": (48.1351, 11.582), "berlin": (52.52, 13.405),
    "hamburg": (53.5511, 9.9937), "dusseldorf": (51.2277, 6.7735), "duesseldorf": (51.2277, 6.7735), "koln": (50.9375, 6.9603),
    "cologne": (50.9375, 6.9603), "stuttgart": (48.7758, 9.1829), "wiesbaden": (50.0782, 8.2398), "mainz": (49.9929, 8.2473),
    "mannheim": (49.4875, 8.466), "hannover": (52.3759, 9.732), "leipzig": (51.3397, 12.3731), "nurnberg": (49.4521, 11.0767),
    "essen": (51.4556, 7.0116), "darmstadt": (49.8728, 8.6512), "bad homburg": (50.2268, 8.6182), "offenbach": (50.0956, 8.7761),
    "wien": (48.2082, 16.3738), "vienna": (48.2082, 16.3738), "graz": (47.0707, 15.4395), "linz": (48.3069, 14.2858),
    "salzburg": (47.8095, 13.055), "innsbruck": (47.2692, 11.4041), "london": (51.5072, -0.1276), "paris": (48.8566, 2.3522),
    "amsterdam": (52.3676, 4.9041), "luxembourg": (49.6116, 6.1319), "luxemburg": (49.6116, 6.1319), "madrid": (40.4168, -3.7038),
}
_lock = threading.Lock()
_pending: set[str] = set()
_worker: threading.Thread | None = None


def _key(location: str) -> str:
    return norm((location or "").split(",")[0])


def _cache() -> dict:
    try:
        return json.loads(CACHE.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return {}


def lookup(location: str) -> tuple[float, float] | None:
    """Koordinaten aus fester Liste/Cache; unbekannte Orte werden zum Nachschlagen vorgemerkt."""
    k = _key(location)
    if not k:
        return None
    if k in CITIES:
        return CITIES[k]
    hit = _cache().get(k)
    if hit:
        return tuple(hit) if hit != "none" else None
    with _lock:
        _pending.add(location.split(",")[0].strip())
    _start_worker()
    return None


def _start_worker() -> None:
    global _worker
    with _lock:
        if _worker and _worker.is_alive():
            return
        _worker = threading.Thread(target=_work, daemon=True)
        _worker.start()


def _work() -> None:
    while True:
        with _lock:
            if not _pending:
                return
            place = _pending.pop()
        cache = _cache()
        if _key(place) in cache:
            continue
        try:
            r = requests.get("https://nominatim.openstreetmap.org/search",
                             params={"q": place, "format": "json", "limit": 1, "countrycodes": "de,ch,at,li,lu,gb,fr,nl"},
                             headers={"User-Agent": "Bewerbungscockpit/1.0 (lokales Studienprojekt)"}, timeout=10)
            data = r.json() if r.ok else []
            cache[_key(place)] = [float(data[0]["lat"]), float(data[0]["lon"])] if data else "none"
        except (requests.RequestException, ValueError, KeyError):
            cache[_key(place)] = "none"
        CACHE.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")
        time.sleep(1.1)  # Nutzungsrichtlinie: höchstens 1 Anfrage pro Sekunde
