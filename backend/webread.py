"""Websuche (DuckDuckGo, ohne Key) und Seiten lesen – jeweils als Live-Schritt im aktuellen Agent-Run.
Eine Quelle wird nur gemeldet, wenn die Seite wirklich abgerufen und Text gefunden wurde."""
from __future__ import annotations

import html
import re
import time
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlparse

import requests

import runs
from sources.details import HEADERS, html_to_text

SKIP_DOMAINS = ("youtube.com", "facebook.com", "instagram.com", "tiktok.com", "x.com", "twitter.com")


def domain(url: str) -> str:
    return urlparse(url).netloc.removeprefix("www.")


def search(ddgs, query: str, max_results: int = 6, news: bool = False) -> list[dict]:
    """Eine DDG-Suche; DuckDuckGo drosselt schnelle Folgeabfragen -> Pause + zweiter Versuch."""
    label = f"Suche News zu „{query}“" if news else f"Durchsuche Web nach „{query}“"
    with runs.step(label, kind="search", agent="Recherche") as st:
        res = []
        for attempt in range(2):
            try:
                raw = ddgs.news(query, max_results=max_results) if news else ddgs.text(re.sub(r"[()/]", " ", query), max_results=max_results)
                for r in raw:
                    url = r.get("url") if news else r.get("href")
                    if url:
                        res.append({"query": query, "title": r.get("title"), "snippet": r.get("body"), "url": url,
                                    "date": (r.get("date") or "")[:10]})
                break
            except Exception:  # noqa: BLE001
                time.sleep(2.5 * (attempt + 1))
        st.done(f"{len(res)} Treffer")
        return res


def fetch(url: str, max_chars: int = 2500) -> dict | None:
    """Seite abrufen und Haupttext extrahieren. None, wenn nicht lesbar."""
    if any(d in url for d in SKIP_DOMAINS) or url.lower().endswith(".pdf"):
        return None
    with runs.step(f"Öffne {domain(url)}", kind="fetch", agent="Recherche") as st:
        try:
            r = requests.get(url, headers=HEADERS, timeout=8)
        except requests.RequestException:
            st.fail("nicht erreichbar")
            return None
        if r.status_code != 200 or "html" not in r.headers.get("content-type", ""):
            st.fail(f"HTTP {r.status_code}")
            return None
        m = re.search(r"(?is)<title[^>]*>(.*?)</title>", r.text)
        title = html.unescape(re.sub(r"\s+", " ", m.group(1))).strip() if m else domain(url)
        text = html_to_text(r.text)
        if len(text) < 200:
            st.fail("kein lesbarer Text")
            return None
        st.done(title[:90])
    runs.source(url, title)
    return {"url": url, "title": title, "text": text[:max_chars]}


def fetch_many(urls: list[str], max_chars: int = 2500, workers: int = 4) -> list[dict]:
    with ThreadPoolExecutor(max_workers=workers) as pool:
        futs = [runs.submit(pool, fetch, u, max_chars) for u in urls]
        return [p for f in futs if (p := f.result())]
