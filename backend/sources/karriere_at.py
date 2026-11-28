"""karriere.at – grösste Jobbörse Österreichs (JSON-Antwort der Suchseite)."""
import requests

from sources.common import UA, clean, country_for, slug

SITE = "https://www.karriere.at"


def search(keyword: str, location: str, contract_type: str = "", limit: int = 30) -> list[dict]:
    if country_for(location) != "Austria":
        return []
    term = f"{contract_type} {keyword}" if contract_type in ("Praktikum", "Werkstudent") else keyword
    jobs, page = [], 1
    while len(jobs) < limit and page <= 3:
        url = f"{SITE}/jobs/{slug(term)}/{slug(location.split(',')[0])}" + (f"?page={page}" if page > 1 else "")
        r = requests.get(url, headers={**UA, "Accept": "application/json", "X-Requested-With": "XMLHttpRequest"}, timeout=20)
        r.raise_for_status()
        lst = (r.json().get("data") or {}).get("jobsSearchList") or {}
        items = (lst.get("activeItems") or {}).get("items") or []
        for it in items:
            x = it.get("jobsItem") or {}
            jobs.append({
                "company": clean((x.get("company") or {}).get("name")),
                "title": clean(x.get("title")),
                "location": clean(", ".join(l.get("name", "") for l in x.get("locations") or []) or location),
                "url": x.get("link") or "",
                "description": clean(x.get("snippet") or x.get("teaser") or ""),
                "posted_at": (x.get("date") or "")[:10] or None,
                "portal": "karriere_at",
            })
        if not items or not (lst.get("loadMoreJobsButton") or {}).get("next"):
            break
        page += 1
    return [j for j in jobs if j["company"] and j["title"]][:limit]
