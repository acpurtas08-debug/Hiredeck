"""Lädt die vollständige Stellenbeschreibung nach (für Anschreiben und Interview)."""
import html
import re
import time

import requests

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36",
    "Accept-Language": "de-CH,de;q=0.9,en;q=0.8",
}
MIN_LEN = 600  # kürzere Texte gelten als Vorschau -> nachladen
MAX_LEN = 8000


def html_to_text(raw: str) -> str:
    s = re.sub(r"(?is)<(script|style|noscript|svg|head|nav|footer).*?</\1>", " ", raw)
    s = re.sub(r"(?i)<li[^>]*>", "\n• ", s)
    s = re.sub(r"(?i)<br\s*/?>|</p>|</div>|</h\d>|</li>|</ul>", "\n", s)
    s = html.unescape(re.sub(r"<[^>]+>", " ", s))
    s = re.sub(r"[ \t\xa0]+", " ", s)
    s = re.sub(r"\n\s*\n+", "\n\n", s)
    return s.strip()


def _get(url: str, **kw) -> requests.Response:
    for attempt in range(3):
        r = requests.get(url, headers={**HEADERS, **kw.pop("headers", {})}, timeout=15, **kw)
        if r.status_code != 429:
            return r
        time.sleep(3 * (attempt + 1))
    return r


def _linkedin(url: str) -> str:
    m = re.search(r"/view/(?:[^/]*-)?(\d+)", url)
    if not m:
        return ""
    r = _get(f"https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/{m.group(1)}")
    body = re.search(r"show-more-less-html__markup[^>]*>(.*?)</div>", r.text, re.S)
    return html_to_text(body.group(1)) if body else ""


def _jobs_ch(url: str) -> str:
    m = re.search(r"/detail/([0-9a-f-]{36})", url)
    if not m:
        return ""
    r = _get(f"https://www.jobs.ch/api/v1/public/search/job/{m.group(1)}", headers={"Accept": "application/json"})
    return html_to_text(r.json().get("template") or "") if r.ok else ""


def _generic(url: str) -> str:
    r = _get(url)
    return html_to_text(r.text) if r.ok and "html" in r.headers.get("content-type", "") else ""


def fetch_description(portal: str, url: str, current: str = "") -> str:
    """Gibt die beste verfügbare Beschreibung zurück; bei Fehlern die bisherige."""
    if len(current or "") >= MIN_LEN or not url:
        return current or ""
    try:
        if portal == "linkedin":
            text = _linkedin(url)
        elif portal == "jobs_ch":
            text = _jobs_ch(url)
        else:
            text = _generic(url)
    except Exception:  # noqa: BLE001  Netzwerkfehler -> mit Vorschau weiterarbeiten
        text = ""
    return text[:MAX_LEN] if len(text) > len(current or "") else (current or "")
