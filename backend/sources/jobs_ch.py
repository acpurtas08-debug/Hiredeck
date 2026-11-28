"""jobs.ch über die öffentliche Such-API (nur Schweizer Standorte)."""
import requests

from sources.common import country_for

API = "https://www.jobs.ch/api/v1/public/search"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36",
    "Accept": "application/json",
}


def search(keyword: str, location: str, contract_type: str = "", limit: int = 30) -> list[dict]:
    if country_for(location) != "Switzerland":
        return []  # jobs.ch deckt nur die Schweiz ab
    query = f"{keyword} {contract_type}".strip() if contract_type in ("Praktikum", "Werkstudent") else keyword
    jobs: list[dict] = []
    page = 1
    while len(jobs) < limit and page <= 5:
        r = requests.get(
            API,
            params={"query": query, "location": location, "rows": 20, "page": page},
            headers=HEADERS,
            timeout=15,
        )
        r.raise_for_status()
        data = r.json()
        for d in data.get("documents", []):
            jobs.append(
                {
                    "company": d.get("company_name") or "",
                    "title": d.get("title") or "",
                    "location": d.get("place") or location,
                    "url": (d.get("_links", {}).get("detail_de") or {}).get("href", ""),
                    "description": d.get("preview") or "",
                    "posted_at": (d.get("publication_date") or "")[:10] or None,
                    "portal": "jobs_ch",
                }
            )
        if page >= data.get("num_pages", 1):
            break
        page += 1
    return [j for j in jobs if j["company"] and j["title"]][:limit]
