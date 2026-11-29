"""Recherche-Agent: Websuche (DuckDuckGo, ohne Key) + Gemini -> Research-Briefing."""
import json
import re
import time

import llm
import webread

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
    try:
        with DDGS() as d:
            for q in queries:
                for r in webread.search(d, q):
                    if r["url"] not in seen:
                        seen.add(r["url"])
                        results.append(r)
                time.sleep(1.0)
            if job.get("portal") != "demo":
                for r in webread.search(d, company, max_results=8, news=True):
                    if r["url"] not in seen:
                        seen.add(r["url"])
                        results.append({**r, "query": "news"})
    except Exception:  # noqa: BLE001
        return results
    return results[:MAX_RESULTS]


def _pick_pages(hits: list[dict], job: dict, n: int) -> list[str]:
    """Welche Treffer lesen wir ganz? Firmenseite und News zuerst, dann Interview-Ratgeber."""
    company = (job.get("company") or "").lower().split()[0] if job.get("company") else ""
    def rank(h):
        dom = webread.domain(h["url"]).lower()
        return (0 if company and company[:5] in dom else 1 if h.get("query") == "news" else 2)
    out, doms = [], set()
    for h in sorted(hits, key=rank):
        dom = webread.domain(h["url"])
        if dom not in doms:
            doms.add(dom)
            out.append(h["url"])
        if len(out) >= n:
            break
    return out


def run(job: dict, profile_brief: str, language: str, read_pages: int = 6) -> dict:
    hits = _search(job, language)
    if not hits:  # DuckDuckGo drosselt zeitweise komplett -> einmal kurz warten und neu versuchen
        time.sleep(6)
        hits = _search(job, language)
    pages = webread.fetch_many(_pick_pages(hits, job, read_pages)) if hits else []
    prompt = (
        f"SPRACHE: {'Deutsch' if language == 'de' else 'Englisch'}\n\n"
        f"STELLENANZEIGE:\nTitel: {job.get('title')}\nUnternehmen: {job.get('company')}\nOrt: {job.get('location')}\n"
        f"{(job.get('description') or '')[:6000]}\n\n"
        f"PROFIL:\n{profile_brief}\n\n"
        f"WEBSUCHERGEBNISSE ({len(hits)}):\n{json.dumps(hits, ensure_ascii=False)}\n\n"
        f"GELESENE SEITEN ({len(pages)}, Auszüge):\n{json.dumps(pages, ensure_ascii=False)}"
    )
    briefing = llm.generate(prompt, system=llm.load_prompt("research"), json_mode=True, temperature=0.3,
                            label=f"Erstelle Research-Briefing aus {len(hits)} Treffern und {len(pages)} Seiten", agent="Recherche")
    briefing["search_hits"] = len(hits)
    briefing["pages_read"] = [{"url": p["url"], "title": p["title"]} for p in pages]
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
