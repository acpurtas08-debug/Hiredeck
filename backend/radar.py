"""Stellen-Radar: Suche über alle Portale -> Deduplizierung -> Match-Score.

Läuft pro Tracker in einem Hintergrund-Thread; Fortschritt liegt in RUNS und
wird vom Frontend abgefragt.
"""
import json
import threading
from concurrent.futures import ThreadPoolExecutor, as_completed

from sqlmodel import Session, select

import events
import runs
import llm
import profile_store
from agents import matcher
from db import Job, Tracker, engine, utcnow
from sources import DEFAULT_SOURCES, SOURCES
from sources.common import dedup_key, fuzzy_key, is_similar

RESULTS_PER_SEARCH = 40
RUNS: dict[int, dict] = {}
_lock = threading.Lock()


def split(s: str) -> list[str]:
    return [x.strip() for x in (s or "").split(",") if x.strip()]


def status(tracker_id: int) -> dict:
    return RUNS.get(tracker_id, {"state": "idle"})


def start(tracker_id: int, rescore: bool = False, run_id: str = "") -> dict:
    with _lock:
        if RUNS.get(tracker_id, {}).get("state") == "running":
            return RUNS[tracker_id]
        RUNS[tracker_id] = {
            "state": "running",
            "step": "Starte …",
            "found": 0,
            "new": 0,
            "to_score": 0,
            "scored": 0,
            "errors": [],
            "portals": {},
            "started_at": utcnow().isoformat(),
        }
    with Session(engine) as s:
        t = s.get(Tracker, tracker_id)
        name = t.name if t else "Tracker"
    run = runs.start("radar", f"Stellen-Scan „{name}“", run_id or None, link="/stellen", agent="Radar")
    RUNS[tracker_id]["run_id"] = run.id
    runs.thread(_run, (tracker_id, rescore), run)
    runs.bind(None)
    return RUNS[tracker_id]


def tracker_context(t: Tracker) -> str:
    return (
        f"Name: {t.name}\nSuchbegriffe: {t.keywords}\nBereich: {t.field}\n"
        f"Vertragsart: {t.contract_type}\nStandort: {t.location}\nUnternehmensgröße: {t.company_size}"
    )


def _run(tracker_id: int, rescore: bool) -> None:
    st = RUNS[tracker_id]
    try:
        # expire_on_commit=False: Objekte bleiben nach Zwischen-Commits lesbar
        with Session(engine, expire_on_commit=False) as s:
            t = s.get(Tracker, tracker_id)
            if not t:
                raise RuntimeError("Tracker nicht gefunden")
            _search(s, t, st)
            active = [p["label"] for p in st["portals"].values() if p["found"]]
            events.log("Radar", f"„{t.name}“: {st['new']} neue Stellen aus {len(active)} Portalen ({st['found']} Treffer gesamt)", "/stellen")
            _score(s, t, st, rescore)
            if st["scored"]:
                events.log("Matcher", f"{st['scored']} Stellen bewertet, {st.get('top', 0)} davon mit Score ≥ 80", "/stellen")
        st["state"] = "done"
        st["step"] = "Fertig"
        runs.finish(f"{st['new']} neue Stellen · {st['scored']} bewertet · {st.get('top', 0)} Top-Treffer")
    except Exception as e:  # noqa: BLE001
        st["state"] = "error"
        st["step"] = f"Abgebrochen: {e}"
        runs.fail(str(e))
    st["finished_at"] = utcnow().isoformat()


def _search_portal(portal: str, keywords: list[str], locations: list[str], contract: str, st: dict) -> list[dict]:
    """Läuft in eigenem Thread: alle Suchbegriffe × Standorte für EIN Portal (nacheinander, schonend)."""
    src = SOURCES[portal]
    info = st["portals"][portal]
    results = []
    combos = [(kw, loc) for loc in locations for kw in keywords]
    with runs.step(f"{src['label']}: durchsuche {len(combos)} Suche(n)", kind="scan", agent="Radar") as step:
        for n, (kw, loc) in enumerate(combos, 1):
            if len(combos) > 1:
                step.progress(f"{src['label']}: „{kw}“ in {loc} ({n}/{len(combos)})")
            try:
                res = src["search"](kw, loc, contract, RESULTS_PER_SEARCH)
            except Exception as e:  # noqa: BLE001  Portal blockt -> überspringen, andere laufen weiter
                info["errors"] += 1
                st["errors"].append(f"{src['label']} ({kw}, {loc}): {str(e)[:120]}")
                continue
            results += res
            info["found"] += len(res)
        info["state"] = "fehler" if info["errors"] and not info["found"] else "fertig"
        if info["state"] == "fehler":
            step.fail("Portal blockt – übersprungen")
        else:
            step.done(f"{len(results)} Stellen")
    return results


def _search(s: Session, t: Tracker, st: dict) -> None:
    keywords = split(t.keywords) or [t.name]
    locations = split(t.location) or ["Zürich"]
    portals = [p for p in (split(t.portals) or DEFAULT_SOURCES) if p in SOURCES]
    # Schlüssel neu berechnen (nicht die gespeicherten), damit Verbesserungen am Abgleich auch für Altbestand gelten
    existing = s.exec(select(Job.company, Job.title, Job.location).where(Job.tracker_id == t.id)).all()
    seen = {dedup_key(c, ti, l) for c, ti, l in existing}
    # unscharfer Abgleich über Portale hinweg (gleiche Firma + Stadt, Titel zu >=75 % gleich)
    fuzzy: dict[tuple, list] = {}
    for c, ti, l in existing:
        fk = fuzzy_key(c, ti, l)
        fuzzy.setdefault((fk[0], fk[2]), []).append(fk)
    st["portals"] = {p: {"label": SOURCES[p]["label"], "state": "läuft", "found": 0, "errors": 0} for p in portals}
    st["step"] = f"Durchsuche {len(portals)} Portale parallel …"

    # Portale parallel abfragen; geschrieben wird nur im Haupt-Thread (SQLite)
    with ThreadPoolExecutor(max_workers=len(portals) or 1) as pool:
        futures = {runs.submit(pool, _search_portal, p, keywords, locations, t.contract_type, st): p for p in portals}
        for fut in as_completed(futures):
            results = fut.result()
            st["found"] += len(results)
            for r in results:
                key = dedup_key(r["company"], r["title"], r["location"])
                fk = fuzzy_key(r["company"], r["title"], r["location"])
                bucket = fuzzy.setdefault((fk[0], fk[2]), [])
                if key in seen or any(is_similar(fk, other) for other in bucket):
                    continue  # gleiche Stelle von anderem Portal / früherem Lauf
                seen.add(key)
                bucket.append(fk)
                s.add(Job(tracker_id=t.id, dedup_key=key, **r))
                st["new"] += 1
            s.commit()
            running = [v["label"] for v in st["portals"].values() if v["state"] == "läuft"]
            st["step"] = f"Warte auf {', '.join(running)} …" if running else "Suche abgeschlossen"
    with runs.step("Dubletten-Abgleich über alle Portale (Firma + Titel + Ort)", agent="Radar") as step:
        step.done(f"{st['new']} neu, {st['found'] - st['new']} bekannt oder doppelt")


def _score(s: Session, t: Tracker, st: dict, rescore: bool) -> None:
    profile, goals, _ = profile_store.load()
    if not profile:
        st["errors"].append("Kein Profil vorhanden – Match-Scores übersprungen. Erst CV analysieren.")
        return
    q = select(Job).where(Job.tracker_id == t.id)
    if not rescore:
        q = q.where(Job.match_score == None)  # noqa: E711
    jobs = s.exec(q).all()
    st["to_score"] = len(jobs)
    brief = matcher.profile_brief(profile, goals)
    ctx = tracker_context(t)
    failures = 0
    if not jobs:
        return
    with runs.step(f"Matcher bewertet {len(jobs)} Stellen gegen dein Profil", kind="think", agent="Matcher") as step:
        _score_batches(s, jobs, brief, ctx, st, step)
        step.done(f"{st['scored']} bewertet, {st.get('top', 0)} mit Score ≥ 80")


def _score_batches(s, jobs, brief, ctx, st, step) -> None:
    failures = 0
    for i in range(0, len(jobs), matcher.BATCH_SIZE):
        batch = jobs[i : i + matcher.BATCH_SIZE]
        st["step"] = f"Match-Score {st['scored'] + 1}–{st['scored'] + len(batch)} von {len(jobs)}"
        try:
            scores = matcher.score_batch([j.model_dump() for j in batch], brief, ctx)
            failures = 0
        except llm.LLMError as e:
            failures += 1
            st["errors"].append(f"Scoring: {str(e)[:120]}")
            if failures >= 3:
                st["errors"].append("Scoring nach 3 Fehlern gestoppt – später erneut aktualisieren.")
                return
            continue
        for j in batch:
            if j.id in scores:
                j.match_score = scores[j.id]["score"]
                j.match_reason = scores[j.id]["reason"]
                j.match_parts_json = json.dumps(scores[j.id].get("parts") or {})
                st["top"] = st.get("top", 0) + int(j.match_score >= 80)
                s.add(j)
        s.commit()
        st["scored"] += len(batch)
        step.progress(f"Matcher bewertet Stellen … {st['scored']}/{len(jobs)}")
