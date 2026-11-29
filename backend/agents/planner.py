"""Planungs-Agent: Interviewplan mit fester 7-Phasen-Struktur."""
import json

import llm

PHASE_KEYS = ["intro_interviewer", "intro_company", "candidate_intro", "cv_fit", "technical", "candidate_questions", "closing"]


def run(job: dict, profile: dict, research: dict, language: str, minutes: int, panel: bool) -> dict:
    slim_research = {k: v for k, v in research.items() if k not in ("markdown", "sources", "search_hits")}
    prompt = (
        f"SPRACHE: {'Deutsch' if language == 'de' else 'Englisch'}\nGESAMTDAUER: {minutes} Minuten\n"
        f"MODUS: {'Panel (2 Interviewer)' if panel else 'Einzel (1 Interviewer)'}\n\n"
        f"STELLENANZEIGE:\nTitel: {job.get('title')}\nUnternehmen: {job.get('company')}\nOrt: {job.get('location')}\n"
        f"{(job.get('description') or '')[:5000]}\n\n"
        f"PROFIL:\n{json.dumps(profile, ensure_ascii=False)}\n\n"
        f"RESEARCH:\n{json.dumps(slim_research, ensure_ascii=False)}"
    )
    plan = llm.generate(prompt, system=llm.load_prompt("planner"), json_mode=True, temperature=0.6, use_cache=False,
                        label="Plane Interviewer und 7 Interviewphasen", agent="Planer")
    return normalize(plan, minutes, panel)


def normalize(plan: dict, minutes: int, panel: bool) -> dict:
    """Erzwingt genau 7 Phasen in fester Reihenfolge und passt die Zeiten an die Gesamtdauer an."""
    raw = plan.get("phases") or []
    by_key = {p.get("key"): p for p in raw}
    phases = []
    for i, key in enumerate(PHASE_KEYS):
        p = dict(by_key.get(key) or (raw[i] if i < len(raw) else {}))
        p["key"] = key
        p.setdefault("title", key)
        p["minutes"] = max(0.5, float(p.get("minutes") or 1))
        p["lead"] = int(p.get("lead") or 0) if panel else 0
        for k in ("statements", "core_questions", "follow_ups"):
            p[k] = [x for x in p.get(k) or [] if x]
        phases.append(p)
    total = sum(p["minutes"] for p in phases)
    for p in phases:
        p["minutes"] = round(p["minutes"] * minutes / total, 1)
    interviewers = (plan.get("interviewers") or [])[: 2 if panel else 1]
    if not interviewers:
        interviewers = [{"name": "Interviewer", "role": "", "background": "", "personality": "", "gender": "m"}]
    if panel and len(interviewers) < 2:
        interviewers.append({**interviewers[0], "name": interviewers[0]["name"] + " (2)"})
    return {"interviewers": interviewers, "phases": phases, "total_minutes": minutes}
