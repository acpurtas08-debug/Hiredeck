"""eFinancialCareers – Jobbörse für Finance (Banking, M&A, PE). Öffentliche Such-API der Website."""
import requests

from sources.common import UA, clean

API = "https://job-search-api.efinancialcareers.com/v1/efc/jobs/search"
SITE = "https://www.efinancialcareers.com"


def search(keyword: str, location: str, contract_type: str = "", limit: int = 30) -> list[dict]:
    # eFC ist englischsprachig: deutsche Vertragsart als englischer Suchbegriff
    extra = {"Praktikum": "intern", "Werkstudent": "working student"}.get(contract_type, "")
    q = f"{keyword} {extra}".strip() if extra and extra not in keyword.lower() else keyword
    jobs, page = [], 1
    while len(jobs) < limit and page <= 3:
        r = requests.get(API, params={"q": q, "location": location, "page": page, "pageSize": 30, "language": "en"},
                         headers={**UA, "Accept": "application/json"}, timeout=20)
        r.raise_for_status()
        data = r.json()
        for x in data.get("data", []):
            loc = x.get("jobLocation") or {}
            jobs.append({
                "company": clean(x.get("companyName") or x.get("clientBrandName")),
                "title": clean(x.get("title")),
                "location": clean(loc.get("displayName") or location),
                "url": SITE + x["detailsPageUrl"] if (x.get("detailsPageUrl") or "").startswith("/") else x.get("detailsPageUrl", ""),
                "description": clean(x.get("summary") or x.get("jobSummary"))[:4000],
                "posted_at": (x.get("postedDate") or "")[:10] or None,
                "portal": "efinancialcareers",
            })
        if page >= (data.get("meta") or {}).get("pageCount", 1):
            break
        page += 1
    return [j for j in jobs if j["company"] and j["title"]][:limit]
