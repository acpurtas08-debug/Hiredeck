"""Schreib-Agent: angepasstes Anschreiben + Lebenslauf, danach Fakten-Check."""
import json
import re

import llm


def _job_text(job: dict) -> str:
    return (
        f"Titel: {job.get('title', '')}\nUnternehmen: {job.get('company', '')}\n"
        f"Ort: {job.get('location', '')}\n\n{job.get('description') or '(keine Beschreibung verfügbar)'}"
    )


_DE = {"und", "der", "die", "das", "mit", "bei", "für", "von", "im", "ich", "sowie", "durch"}
_EN = {"and", "the", "with", "for", "of", "in", "at", "to", "as", "through", "including"}


def detect_lang(text: str) -> str:
    words = re.findall(r"[a-zäöüß]+", (text or "").lower())
    de = sum(w in _DE for w in words)
    en = sum(w in _EN for w in words)
    return "de" if de > en else "en"


def _norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", (s or "").lower())


def postprocess_cv(cv: dict, profile: dict) -> dict:
    """Code-seitige Absicherung dessen, was der Prompt verlangt (LLMs halten sich nicht immer daran)."""
    lang = detect_lang(json.dumps(profile.get("experience", []), ensure_ascii=False))
    cv["language"] = lang
    # Kurzprofil in falscher Sprache -> Original aus dem Profil verwenden
    if cv.get("summary") and detect_lang(cv["summary"]) != lang:
        cv["summary"] = profile.get("summary", "")
    # Dopplungen: Auszeichnungen, die schon als Detail einer Station stehen, entfernen
    seen = [
        _norm(d)
        for sec in ("education", "experience")
        for e in cv.get(sec, [])
        for d in (e.get("details") or e.get("bullets") or [])
    ]
    cv["achievements"] = [
        a for a in cv.get("achievements") or [] if a and not any(_norm(a)[:40] in s or s[:40] in _norm(a) for s in seen if s)
    ]
    return cv


def generate(profile: dict, goals: dict, job: dict) -> dict:
    rules = "\n".join(f"- {r}" for r in goals.get("rules", []))
    prompt = (
        f"PROFIL (einzige Faktenquelle):\n{json.dumps(profile, ensure_ascii=False)}\n\n"
        f"ZIELE/ZEITRAUM: {goals.get('timeframe') or '(nicht angegeben – keine Aussage zu Verfügbarkeit oder Startdatum machen)'}\n\n"
        f"REGELN DES KANDIDATEN:\n{rules or '-'}\n\n"
        f"STELLENANZEIGE:\n{_job_text(job)}"
    )
    draft = llm.generate(prompt, system=llm.load_prompt("writer"), json_mode=True, temperature=0.5,
                         label="Schreibe Anschreiben und passe Lebenslauf an", agent="Schreiber")
    draft["cv"] = postprocess_cv(draft.get("cv") or {}, profile)
    return draft


def fact_check(profile: dict, goals: dict, job: dict, draft: dict) -> dict:
    rules = "\n".join(f"- {r}" for r in goals.get("rules", []))
    prompt = (
        f"PROFIL:\n{json.dumps(profile, ensure_ascii=False)}\n\n"
        f"ZEITRAUM: {goals.get('timeframe') or '(nicht angegeben)'}\n\nREGELN:\n{rules or '-'}\n\n"
        f"STELLENANZEIGE:\n{_job_text(job)}\n\n"
        f"ENTWURF:\n{json.dumps({'cover_letter': draft.get('cover_letter'), 'cv': draft.get('cv')}, ensure_ascii=False)}"
    )
    try:
        # bewusst das stärkere Modell: der Check soll Fehler des Schreib-Agenten finden
        res = llm.generate(prompt, system=llm.load_prompt("fact_checker"), json_mode=True, temperature=0.0,
                           label="Faktencheck: jede Aussage gegen das Profil prüfen", agent="Faktencheck")
        return {"ok": bool(res.get("ok")), "issues": res.get("issues", [])}
    except llm.LLMError as e:
        return {"ok": None, "issues": [], "error": f"Fakten-Check nicht verfügbar: {e}"}
