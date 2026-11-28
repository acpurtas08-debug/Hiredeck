"""Bundesagentur für Arbeit – Jobsuche (offizielle, öffentliche API; nur Deutschland)."""
import re

import requests

from sources.common import clean, country_for

API = "https://rest.arbeitsagentur.de/jobboerse/jobsuche-service/pc/v6/jobs"
HEADERS = {
    "User-Agent": "Jobsuche/2.9.2 (de.arbeitsagentur.jobboerse; build:1077; iOS 15.1.0) Alamofire/5.4.4",
    "X-API-Key": "jobboerse-jobsuche",  # öffentlicher Schlüssel der Jobbörse-App
    "Accept": "application/json",
}
# Angebotsart: 1 = Arbeit, 34 = Praktikum/Trainee
ANGEBOTSART = {"Praktikum": "34", "Vollzeit": "1", "Werkstudent": "1"}


def search(keyword: str, location: str, contract_type: str = "", limit: int = 30) -> list[dict]:
    if country_for(location) != "Germany":
        return []
    params = {"was": keyword, "wo": location, "umkreis": 30, "size": min(limit, 100), "page": 1}
    if contract_type in ANGEBOTSART:
        params["angebotsart"] = ANGEBOTSART[contract_type]
        # Vertragsart steckt im Filter; doppelt im Suchtext ("M&A Praktikum") liefert die API 0 Treffer
        was = re.sub(r"\b(praktikum|praktikant(in)?|intern(ship)?|werkstudent(in)?|trainee)\b", " ", keyword, flags=re.I)
        params["was"] = re.sub(r"\s+", " ", was).strip() or keyword
    if contract_type == "Werkstudent":
        params["was"] = f"{params['was']} Werkstudent"
    r = requests.get(API, params=params, headers=HEADERS, timeout=20)
    r.raise_for_status()
    jobs = []
    for x in r.json().get("ergebnisliste", []):
        loc = (x.get("stellenlokationen") or [{}])[0].get("adresse", {})
        ref = x.get("referenznummer", "")
        jobs.append({
            "company": clean(x.get("firma")),
            "title": clean(x.get("stellenangebotsTitel")),
            "location": clean(loc.get("ort") or location),
            "url": f"https://www.arbeitsagentur.de/jobsuche/jobdetail/{ref}" if ref else "",
            "description": "",
            "posted_at": (x.get("datumErsteVeroeffentlichung") or "")[:10] or None,
            "portal": "arbeitsagentur",
        })
    return [j for j in jobs if j["company"] and j["title"]][:limit]
