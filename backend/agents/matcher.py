"""Match-Agent: bewertet Stellen gegen Profil + Ziele (Score 0-100 + Begründung)."""
import json

import llm

BATCH_SIZE = 12


def profile_brief(profile: dict, goals: dict) -> str:
    """Kompakte Profilbeschreibung, damit pro Anfrage wenig Tokens verbraucht werden."""
    exp = [
        f"- {e.get('role', '')} bei {e.get('company', '')} ({e.get('start', '')}–{e.get('end', '')})"
        for e in profile.get("experience", [])
    ]
    edu = [f"- {e.get('degree', '')}, {e.get('institution', '')}" for e in profile.get("education", [])]
    skills = profile.get("skills", {})
    return "\n".join(
        [
            "KANDIDAT",
            profile.get("summary", ""),
            "Ausbildung:",
            *edu,
            "Erfahrung:",
            *exp,
            "Skills: " + ", ".join(skills.get("technical", []) + skills.get("software", [])),
            "",
            "ZIELE",
            "Zielrollen: " + ", ".join(goals.get("roles", [])),
            "Branchen: " + ", ".join(goals.get("industries", [])),
            "Regionen: " + ", ".join(goals.get("regions", [])),
            "Zeitraum: " + goals.get("timeframe", ""),
            "Unternehmensgröße: " + ", ".join(goals.get("company_size", [])),
        ]
    )


def score_batch(jobs: list[dict], brief: str, tracker_context: str) -> dict[int, dict]:
    """jobs: [{id, title, company, location, description}] -> {id: {score, reason}}"""
    payload = [
        {
            "id": j["id"],
            "title": j["title"],
            "company": j["company"],
            "location": j["location"],
            "description": (j.get("description") or "")[:1200],
        }
        for j in jobs
    ]
    prompt = (
        f"{brief}\n\nSUCHAUFTRAG (Tracker)\n{tracker_context}\n\n"
        f"STELLEN\n{json.dumps(payload, ensure_ascii=False)}"
    )
    result = llm.generate(
        prompt, system=llm.load_prompt("matcher"), json_mode=True, temperature=0.2, fast=True
    )
    out: dict[int, dict] = {}
    for r in (result or {}).get("results", []):
        try:
            parts = {}
            for k in PARTS:
                try:
                    parts[k] = max(0, min(100, int((r.get("parts") or {}).get(k))))
                except (TypeError, ValueError):
                    pass
            out[int(r["id"])] = {
                "score": max(0, min(100, int(r["score"]))),
                "reason": str(r.get("reason", "")).strip(),
                "parts": parts,
            }
        except (KeyError, ValueError, TypeError):
            continue
    return out


PARTS = ["skills", "branche", "standort", "timing", "senioritaet"]


def extract_keywords(job: dict) -> list[str]:
    """Schlüsselwörter der Anzeige (Fähigkeiten, Tools, Aufgaben) – für die Markierung in Anschreiben/CV."""
    text = f"{job.get('title', '')}\n{(job.get('description') or '')[:5000]}"
    res = llm.generate(
        "Extrahiere 12–20 Schlüsselwörter aus dieser Stellenanzeige: Fähigkeiten, Tools, Fachbegriffe, Aufgaben "
        "(z. B. \"Due Diligence\", \"Financial Modelling\", \"Excel\", \"Teaser\"). Kurz (1–3 Wörter), in der Sprache "
        "der Anzeige, so geschrieben wie im Text. Keine Firmennamen, keine Orte, keine Floskeln wie \"teamfähig\".\n\n"
        f"ANZEIGE:\n{text}\n\nAntworte als JSON: {{\"keywords\": [\"...\"]}}",
        json_mode=True, temperature=0.0, fast=True, max_retries=3,
    )
    seen, out = set(), []
    for k in res.get("keywords") or []:
        k = str(k).strip()
        if 2 <= len(k) <= 40 and k.lower() not in seen:
            seen.add(k.lower())
            out.append(k)
    return out[:20]
