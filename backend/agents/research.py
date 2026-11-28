"""Recherche-Agent: Websuche (DuckDuckGo, ohne Key) + Gemini -> Research-Briefing."""
import json
import re
import time

import llm

MAX_RESULTS = 30


def _search(job: dict, language: str) -> list[dict]:
    """Sammelt Suchtreffer. Fehler der Suche brechen nichts ab – dann nur Stellenanzeige."""
    try:
        from ddgs import DDGS
    except ImportError:
        return []
    company = job.get("company", "")
    city = (job.get("location") or "").split(",")[0]
    title = job.get("title", "")
    queries = [f"{title} interview questions", "M&A internship interview technical questions valuation"]
    if job.get("portal") != "demo":  # Demo-Stelle ist fiktiv -> keine Firmensuche
        queries = [
            f"{company} {city}",
            f"{company} M&A transactions deals 2026",
            f"{company} culture values careers",
        ] + queries
    results, seen = [], set()

    def text_search(d, q):
        # DuckDuckGo drosselt schnelle Folgeabfragen -> Pause + ein zweiter Versuch
        for attempt in range(2):
            try:
                return list(d.text(q, max_results=6))
            except Exception:  # noqa: BLE001
                time.sleep(2.5 * (attempt + 1))
        return []

    try:
        with DDGS() as d:
            for q in queries:
                for r in text_search(d, re.sub(r"[()/]", " ", q)):
                    if r.get("href") and r["href"] not in seen:
                        seen.add(r["href"])
                        results.append({"query": q, "title": r.get("title"), "snippet": r.get("body"), "url": r["href"]})
                time.sleep(1.0)
            if job.get("portal") != "demo":
                try:
                    for r in d.news(company, max_results=8):
                        if r.get("url") and r["url"] not in seen:
                            seen.add(r["url"])
                            results.append({"query": "news", "title": r.get("title"), "snippet": r.get("body"),
                                            "url": r["url"], "date": (r.get("date") or "")[:10]})
                except Exception:  # noqa: BLE001
                    pass
    except Exception:  # noqa: BLE001
        return results
    return results[:MAX_RESULTS]


def run(job: dict, profile_brief: str, language: str) -> dict:
    hits = _search(job, language)
    if not hits:  # DuckDuckGo drosselt zeitweise komplett -> einmal kurz warten und neu versuchen
        time.sleep(6)
        hits = _search(job, language)
    prompt = (
        f"SPRACHE: {'Deutsch' if language == 'de' else 'Englisch'}\n\n"
        f"STELLENANZEIGE:\nTitel: {job.get('title')}\nUnternehmen: {job.get('company')}\nOrt: {job.get('location')}\n"
        f"{(job.get('description') or '')[:6000]}\n\n"
        f"PROFIL:\n{profile_brief}\n\n"
        f"WEBSUCHERGEBNISSE ({len(hits)}):\n{json.dumps(hits, ensure_ascii=False)}"
    )
    briefing = llm.generate(prompt, system=llm.load_prompt("research"), json_mode=True, temperature=0.3)
    briefing["search_hits"] = len(hits)
    briefing["markdown"] = to_markdown(briefing, job)
    return briefing


def to_markdown(b: dict, job: dict) -> str:
    """Briefing zusätzlich als Markdown (Export / Präsentation)."""
    lines = [f"# Research-Briefing: {job.get('company')} – {job.get('title')}", ""]
    for key, title in [("company_overview", "Unternehmen"), ("business_model", "Geschäftsmodell"),
                       ("team_and_role", "Team & Rolle"), ("culture", "Kultur")]:
        if b.get(key):
            lines += [f"## {title}", b[key], ""]
    if b.get("recent_news"):
        lines.append("## Aktuelle News")
        lines += [f"- **{n.get('title')}** ({n.get('date', '')}): {n.get('summary')} [{n.get('url')}]({n.get('url')})" for n in b["recent_news"]]
        lines.append("")
    for key, title in [("typical_questions", "Typische Fragen"), ("case_or_technical_topics", "Fachthemen"),
                       ("talking_points", "Talking Points"), ("smart_questions_to_ask", "Eigene Fragen")]:
        if b.get(key):
            lines += [f"## {title}", *[f"- {x}" for x in b[key]], ""]
    if b.get("sources"):
        lines += ["## Quellen", *[f"- [{s.get('title')}]({s.get('url')})" for s in b["sources"]]]
    return "\n".join(lines)
