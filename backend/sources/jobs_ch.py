"""jobs.ch und jobup.ch (beide JobCloud) über die öffentliche Such-API – nur Schweizer Standorte."""
import requests

from sources.common import country_for

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36",
    "Accept": "application/json",
}


CONTRACT_WORDS = {
    "de": {"Praktikum": "Praktikum", "Werkstudent": "Werkstudent"},
    "fr": {"Praktikum": "stage", "Werkstudent": "stage"},  # Westschweiz: französische Suchbegriffe
}


def make_search(host: str, portal: str, detail_lang: str):
    api = f"https://www.{host}/api/v1/public/search"

    def search(keyword: str, location: str, contract_type: str = "", limit: int = 30) -> list[dict]:
        if country_for(location) != "Switzerland":
            return []
        word = CONTRACT_WORDS[detail_lang].get(contract_type)
        query = f"{keyword} {word}".strip() if word else keyword
        jobs: list[dict] = []
        page = 1
        while len(jobs) < limit and page <= 5:
            r = requests.get(api, params={"query": query, "location": location, "rows": 20, "page": page},
                             headers=HEADERS, timeout=15)
            r.raise_for_status()
            data = r.json()
            for d in data.get("documents", []):
                links = d.get("_links", {})
                link = (links.get(f"detail_{detail_lang}") or links.get("detail_de") or {}).get("href", "")
                jobs.append({
                    "company": d.get("company_name") or "",
                    "title": d.get("title") or "",
                    "location": d.get("place") or location,
                    "url": link,
                    "description": d.get("preview") or "",
                    "posted_at": (d.get("publication_date") or "")[:10] or None,
                    "portal": portal,
                })
            if page >= data.get("num_pages", 1):
                break
            page += 1
        return [j for j in jobs if j["company"] and j["title"]][:limit]

    return search


search = make_search("jobs.ch", "jobs_ch", "de")
search_jobup = make_search("jobup.ch", "jobup", "fr")
