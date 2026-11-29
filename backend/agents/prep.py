"""Interview-Vorbereitung: Recherche -> Briefing -> Faktencheck -> Fragen -> Story-Bank/Pitch/Lernkarten.

Jeder Schritt ist ein echter Live-Schritt im Agent-Run. Firmenaussagen tragen eine Quellen-ID
(S0 = Stellenanzeige, S1… = tatsächlich gelesene Seiten); der Faktencheck entfernt alles, was die
Quelle nicht hergibt oder eine gleichnamige andere Firma betrifft.
"""
from __future__ import annotations

import json
import time
from datetime import date

import llm
import runs
import webread

FACT_KEYS = ["business_model", "size_locations", "positioning", "competitors", "culture", "team"]
MAX_PAGES = 7


def _queries(job: dict) -> list[str]:
    title = job.get("title", "")
    if job.get("portal") == "demo":  # fiktive Firma: nur allgemeine Recherche
        return [f"{title} interview questions", "M&A Boutique Interview Ablauf Praktikum", "KMU Unternehmensbewertung Nachfolge M&A"]
    company = job.get("company", "")
    city = (job.get("location") or "").split(",")[0]
    return [
        f"{company} {city}",
        f"{company} über uns Team Standorte",
        f"{company} Transaktionen Deals 2026",
        f"{company} interview process {title.split('(')[0][:40]}",
        f"{company} culture values careers",
    ]


def gather(job: dict) -> tuple[list[dict], list[dict]]:
    """Websuche + Seiten lesen. Gibt (Quellen, Suchtreffer) zurück. S0 = Stellenanzeige."""
    sources = [{"id": "S0", "url": job.get("url") or "", "title": f"Stellenanzeige: {job.get('title')}",
                "domain": webread.domain(job.get("url") or "") or job.get("portal", ""), "date": str(job.get("posted_at") or "")[:10],
                "text": (job.get("description") or "")[:5000]}]
    hits, seen = [], set()
    try:
        from ddgs import DDGS
        with DDGS() as d:
            for q in _queries(job):
                for r in webread.search(d, q):
                    if r["url"] not in seen:
                        seen.add(r["url"])
                        hits.append(r)
                time.sleep(1.0)
            if job.get("portal") != "demo":
                for r in webread.search(d, job.get("company", ""), max_results=8, news=True):
                    if r["url"] not in seen:
                        seen.add(r["url"])
                        hits.append({**r, "query": "news"})
    except Exception:  # noqa: BLE001  Suche gedrosselt -> mit dem weiter, was da ist
        pass

    company = (job.get("company") or "").lower().split()[0][:6] if job.get("company") else ""

    def rank(h):
        dom = webread.domain(h["url"]).lower()
        return 0 if company and company in dom else 1 if h.get("query") == "news" else 2

    urls, doms = [], set()
    for h in sorted(hits, key=rank):
        dom = webread.domain(h["url"])
        if dom not in doms:
            doms.add(dom)
            urls.append(h["url"])
        if len(urls) >= MAX_PAGES:
            break
    dates = {h["url"]: h.get("date") for h in hits}
    today = date.today().isoformat()
    for i, p in enumerate(webread.fetch_many(urls, max_chars=3000), 1):
        sources.append({"id": f"S{i}", "url": p["url"], "title": p["title"], "domain": webread.domain(p["url"]),
                        "date": dates.get(p["url"]) or "", "retrieved": today, "text": p["text"]})
    return sources, hits


def _src_block(sources: list[dict]) -> str:
    return json.dumps([{k: s[k] for k in ("id", "title", "url", "date", "text")} for s in sources], ensure_ascii=False)


def briefing(job: dict, sources: list[dict], hits: list[dict]) -> dict:
    prompt = (
        f"STELLENANZEIGE (S0):\nTitel: {job.get('title')}\nUnternehmen: {job.get('company')}\nOrt: {job.get('location')}\n\n"
        f"QUELLEN:\n{_src_block(sources)}\n\n"
        f"SUCHTREFFER (nur Kontext, nicht zitierfähig):\n{json.dumps([{k: h.get(k) for k in ('title', 'snippet', 'date')} for h in hits[:20]], ensure_ascii=False)}"
    )
    b = llm.generate(prompt, system=llm.load_prompt("prep_briefing"), json_mode=True, temperature=0.2,
                     label=f"Briefing-Agent: Firmenprofil aus {len(sources)} Quellen", use_cache=False, agent="Recherche")
    valid = {s["id"] for s in sources} | {"allgemein"}
    # Aussagen ohne gültige Quelle fliegen raus (nichts erfinden)
    for k in FACT_KEYS:
        b[k] = [f for f in (b.get(k) or []) if isinstance(f, dict) and f.get("text") and f.get("src") in valid]
    b["key_figures"] = [f for f in (b.get("key_figures") or []) if isinstance(f, dict) and f.get("src") in valid and f.get("value")]
    b["news"] = [n for n in (b.get("news") or []) if isinstance(n, dict) and n.get("src") in valid and n.get("src") != "allgemein"]
    return b


def factcheck(b: dict, sources: list[dict]) -> dict:
    """Jede Firmenaussage gegen ihre Quelle prüfen; falsche/verwechselte entfernen."""
    items, n = [], 0
    for k in FACT_KEYS + ["key_figures", "news"]:
        for f in b.get(k) or []:
            if f.get("src") in ("allgemein", None):
                continue
            n += 1
            f["_id"] = f"A{n}"
            text = f.get("text") or f"{f.get('label', '')}: {f.get('value', '')}" if k == "key_figures" else f.get("text") or f.get("summary")
            items.append({"id": f["_id"], "aussage": text if k != "news" else f"{f.get('title')}: {f.get('summary')}", "quelle": f["src"]})
    result = {"checked": len(items), "removed": []}
    if not items:
        return result
    used = {i["quelle"] for i in items}
    prompt = (f"UNTERNEHMEN: {b.get('_company')}\n\nAUSSAGEN:\n{json.dumps(items, ensure_ascii=False)}\n\n"
              f"QUELLEN:\n{_src_block([s for s in sources if s['id'] in used])}")
    with runs.step(f"Faktencheck: {len(items)} Firmenaussagen gegen ihre Quellen prüfen", kind="think", agent="Faktencheck") as st:
        try:
            res = llm.generate(prompt, system=llm.load_prompt("prep_factcheck"), json_mode=True, temperature=0.0, use_cache=False)
        except llm.LLMError:
            result["error"] = "Faktencheck nicht verfügbar"
            st.fail("nicht verfügbar")
            return result
        wrong_n = sum(1 for x in res.get("checks", []) if x.get("verdict") == "falsch")
        st.done(f"{len(items) - wrong_n} bestätigt, {wrong_n} ohne Beleg entfernt")
    wrong = {c["id"]: c.get("reason", "") for c in res.get("checks", []) if c.get("verdict") == "falsch"}
    for k in FACT_KEYS + ["key_figures", "news"]:
        kept = []
        for f in b.get(k) or []:
            if f.get("_id") in wrong:
                result["removed"].append({"text": f.get("text") or f.get("title") or f.get("value"), "reason": wrong[f["_id"]]})
            else:
                f.pop("_id", None)
                kept.append(f)
        b[k] = kept
    return result


def _profile_text(profile: dict, goals: dict) -> str:
    return json.dumps({"profil": profile, "ziele": goals}, ensure_ascii=False)[:9000]


def _brief_text(b: dict) -> str:
    keep = {k: b.get(k) for k in FACT_KEYS + ["key_figures", "news", "tasks", "looking_for", "process"]}
    return json.dumps(keep, ensure_ascii=False)[:6000]


def questions(job: dict, profile: dict, goals: dict, b: dict) -> dict:
    prompt = (f"STELLE:\n{job.get('title')} bei {job.get('company')} ({job.get('location')})\n{(job.get('description') or '')[:3500]}\n\n"
              f"PROFIL:\n{_profile_text(profile, goals)}\n\nBRIEFING:\n{_brief_text(b)}")
    res = llm.generate(prompt, system=llm.load_prompt("prep_questions"), json_mode=True, temperature=0.4,
                       label="Fragen-Agent: Top-15-Fragen mit Antwortskizzen aus deinem Lebenslauf", use_cache=False, agent="Coach")
    qs = [q for q in res.get("questions") or [] if isinstance(q, dict) and q.get("q")]
    for i, q in enumerate(qs):
        q["id"] = f"q{i + 1}"
        if q.get("group") not in ("fit", "cv", "technical", "market"):
            q["group"] = "fit"
    return {"fit": res.get("fit") or {}, "questions": qs[:15]}


def coach(job: dict, profile: dict, goals: dict, b: dict) -> dict:
    prompt = (f"STELLE:\n{job.get('title')} bei {job.get('company')} ({job.get('location')})\n{(job.get('description') or '')[:3000]}\n\n"
              f"PROFIL:\n{_profile_text(profile, goals)}\n\nBRIEFING:\n{_brief_text(b)}")
    res = llm.generate(prompt, system=llm.load_prompt("prep_coach"), json_mode=True, temperature=0.5,
                       label="Story-Agent: STAR-Geschichten, Elevator Pitch und Lernkarten", use_cache=False, agent="Coach")
    for i, c in enumerate(res.get("flashcards") or []):
        c["id"] = f"f{i + 1}"
    for i, s in enumerate(res.get("stories") or []):
        s["id"] = f"s{i + 1}"
    return res


def run(job: dict, profile: dict, goals: dict) -> dict:
    sources, hits = gather(job)
    b = briefing(job, sources, hits)
    b["_company"] = job.get("company")
    fc = factcheck(b, sources)
    b.pop("_company", None)
    q = questions(job, profile, goals, b)
    c = coach(job, profile, goals, b)
    return {
        "sources": [{k: s.get(k) for k in ("id", "url", "title", "domain", "date", "retrieved")} for s in sources],
        "briefing": b,
        "factcheck": fc,
        "fit": q["fit"],
        "questions": q["questions"],
        "stories": c.get("stories") or [],
        "pitch": c.get("pitch") or {},
        "flashcards": c.get("flashcards") or [],
        "ask": c.get("ask") or [],
        "checklist": c.get("checklist") or {},
        "generated_at": date.today().isoformat(),
    }


def practice(question: str, sketch: str, answer: str) -> dict:
    prompt = f"FRAGE:\n{question}\n\nANTWORTSKIZZE:\n{sketch}\n\nANTWORT:\n{answer}"
    return llm.generate(prompt, system=llm.load_prompt("prep_practice"), json_mode=True, temperature=0.2, fast=True, use_cache=False)
