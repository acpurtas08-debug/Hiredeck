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
            out[int(r["id"])] = {
                "score": max(0, min(100, int(r["score"]))),
                "reason": str(r.get("reason", "")).strip(),
            }
        except (KeyError, ValueError, TypeError):
            continue
    return out
