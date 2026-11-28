"""StepStone (stepstone.de) – Suchergebnisse aus dem eingebetteten Seitenzustand."""
import json
import re

import requests

from sources.common import UA, clean, country_for, slug

# stepstone.at blockt automatisierte Abrufe (403) – Österreich deckt karriere.at ab
HOSTS = {"Germany": "https://www.stepstone.de"}
STATE = re.compile(r"window\.__PRELOADED_STATE__\[\"app-unifiedResultlist\"\]\s*=\s*(\{.*?\});\s*</script>", re.S)


def _items(state: dict) -> list[dict]:
    return (state.get("searchResults") or {}).get("items") or []


def search(keyword: str, location: str, contract_type: str = "", limit: int = 30) -> list[dict]:
    host = HOSTS.get(country_for(location))
    if not host:
        return []  # keine Schweizer StepStone-Seite
    term = f"{keyword} {contract_type}" if contract_type == "Werkstudent" else keyword
    jobs, page = [], 1
    while len(jobs) < limit and page <= 3:
        url = f"{host}/jobs/{slug(term)}/in-{slug(location.split(',')[0])}" + (f"?page={page}" if page > 1 else "")
        r = requests.get(url, headers=UA, timeout=20)
        r.raise_for_status()
        m = STATE.search(r.text)
        if not m:
            raise RuntimeError("Seitenaufbau geändert oder Anfrage blockiert")
        items = _items(json.loads(m.group(1)))
        if not items:
            break
        for x in items:
            link = x.get("url") or ""
            jobs.append({
                "company": clean(x.get("companyName")),
                "title": clean(x.get("title")),
                "location": clean(x.get("location") or location),
                "url": (host + link) if link.startswith("/") else link.split("?")[0],
                "description": clean(x.get("textSnippet")),
                "posted_at": (x.get("datePosted") or "")[:10] or None,
                "portal": "stepstone",
            })
        page += 1
    return [j for j in jobs if j["company"] and j["title"]][:limit]
