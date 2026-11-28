"""Stellen-Radar: Suche über alle Portale -> Deduplizierung -> Match-Score.

Läuft pro Tracker in einem Hintergrund-Thread; Fortschritt liegt in RUNS und
wird vom Frontend abgefragt.
"""
import threading

from sqlmodel import Session, select

import llm
import profile_store
from agents import matcher
from db import Job, Tracker, engine, utcnow
from sources import DEFAULT_SOURCES, SOURCES
from sources.common import dedup_key

RESULTS_PER_SEARCH = 40
RUNS: dict[int, dict] = {}
_lock = threading.Lock()


def split(s: str) -> list[str]:
    return [x.strip() for x in (s or "").split(",") if x.strip()]


def status(tracker_id: int) -> dict:
    return RUNS.get(tracker_id, {"state": "idle"})


def start(tracker_id: int, rescore: bool = False) -> dict:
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
            "started_at": utcnow().isoformat(),
        }
    threading.Thread(target=_run, args=(tracker_id, rescore), daemon=True).start()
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
            _score(s, t, st, rescore)
        st["state"] = "done"
        st["step"] = "Fertig"
    except Exception as e:  # noqa: BLE001
        st["state"] = "error"
        st["step"] = f"Abgebrochen: {e}"
    st["finished_at"] = utcnow().isoformat()


def _search(s: Session, t: Tracker, st: dict) -> None:
    keywords = split(t.keywords) or [t.name]
    locations = split(t.location) or ["Zürich"]
    portals = [p for p in (split(t.portals) or DEFAULT_SOURCES) if p in SOURCES]
    seen = set(s.exec(select(Job.dedup_key).where(Job.tracker_id == t.id)).all())

    for portal in portals:
        src = SOURCES[portal]
        for loc in locations:
            for kw in keywords:
                st["step"] = f"{src['label']}: „{kw}“ in {loc}"
                try:
                    results = src["search"](kw, loc, t.contract_type, RESULTS_PER_SEARCH)
                except Exception as e:  # noqa: BLE001  Portal blockt -> überspringen
                    st["errors"].append(f"{src['label']} ({kw}, {loc}): {str(e)[:120]}")
                    continue
                st["found"] += len(results)
                for r in results:
                    key = dedup_key(r["company"], r["title"], r["location"])
                    if key in seen:
                        continue
                    seen.add(key)
                    s.add(Job(tracker_id=t.id, dedup_key=key, **r))
                    st["new"] += 1
                s.commit()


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
                s.add(j)
        s.commit()
        st["scored"] += len(batch)
