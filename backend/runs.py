"""Agent-Läufe ("Runs") mit Live-Schritten.

Jeder längere Ablauf (Stellen-Scan, Unterlagen schreiben, Interview vorbereiten, Bericht, Gmail-Sync …)
ist ein Run mit eigener run_id. Agenten melden darin ECHTE Arbeitsschritte:

    with runs.step("Durchsuche Web nach 'Alantra M&A'", kind="search") as st:
        hits = ddgs.text(...)
        st.done(f"{len(hits)} Treffer")
    runs.source(url, title)          # nur für Seiten, die wirklich abgerufen wurden

Der aktuelle Run steckt in einer ContextVar – tief im Code (llm.py, Quellen) kann man melden, ohne
die run_id durchzureichen. Ohne aktiven Run sind alle Aufrufe wirkungslos.
Das Frontend liest die Events per Server-Sent Events (GET /api/runs/{id}/events).
"""
from __future__ import annotations

import contextvars
import json
import threading
import time
import uuid
from contextlib import contextmanager
from urllib.parse import urlparse

from config import DATA_DIR

RUN_DIR = DATA_DIR / "runs"
_current: contextvars.ContextVar["Run | None"] = contextvars.ContextVar("agent_run", default=None)
RUNS: dict[str, "Run"] = {}
_cond = threading.Condition()
GLOBAL: list[dict] = []  # letzte Events aller Runs (für die Live-Leiste im Command Center)
_seq = 0


class Run:
    def __init__(self, run_id: str, kind: str, title: str, link: str = "", agent: str = ""):
        self.id = run_id
        self.kind = kind
        self.title = title
        self.link = link
        self.agent = agent
        self.status = "running"
        self.started = time.time()
        self.ended: float | None = None
        self.events: list[dict] = []
        self.sources: set[str] = set()
        self.steps = 0
        self.current = ""  # Text des laufenden Schritts
        self._step_seq = 0

    def summary(self) -> dict:
        return {"id": self.id, "kind": self.kind, "title": self.title, "link": self.link, "status": self.status,
                "started": self.started, "ended": self.ended, "steps": self.steps, "sources": len(self.sources),
                "current": self.current, "agent": self.agent}


def _emit(run: Run, type_: str, **data) -> dict:
    global _seq
    with _cond:
        _seq += 1
        ev = {"seq": _seq, "run_id": run.id, "type": type_, "t": round(time.time() - run.started, 2), **data}
        run.events.append(ev)
        GLOBAL.append({**ev, "run_title": run.title, "run_kind": run.kind})
        del GLOBAL[:-500]
        _cond.notify_all()
    return ev


def _persist_event(run: Run, text: str, level: str = "step") -> None:
    """Fertige Schritte zusätzlich in agent_events (Feed im Command Center)."""
    try:
        from sqlmodel import Session

        from db import AgentEvent, engine
        with Session(engine) as s:
            s.add(AgentEvent(agent=run.agent or run.kind, text=text[:300], link=run.link, run_id=run.id, level=level))
            s.commit()
    except Exception:  # noqa: BLE001  Protokoll darf nie den Ablauf stören
        pass


# ---------------------------------------------------------------- Run-Steuerung
def start(kind: str, title: str, run_id: str | None = None, link: str = "", agent: str = "") -> Run:
    """Neuen Run anlegen und im aktuellen Kontext aktiv setzen."""
    rid = (run_id or uuid.uuid4().hex[:12])[:40]
    run = Run(rid, kind, title, link, agent)
    with _cond:
        RUNS[rid] = run
        _cond.notify_all()
    _current.set(run)
    _emit(run, "run_start", title=title, kind=kind, link=link)
    return run


def current() -> Run | None:
    return _current.get()


def bind(run: Run | None) -> None:
    """Run im aktuellen Thread aktiv setzen (Threads erben die ContextVar nicht automatisch)."""
    _current.set(run)


def submit(pool, fn, *args, **kw):
    """ThreadPoolExecutor.submit mit übernommenem Run-Kontext."""
    ctx = contextvars.copy_context()
    return pool.submit(ctx.run, fn, *args, **kw)


def thread(target, args=(), run: Run | None = None) -> threading.Thread:
    run = run or current()

    def wrapped():
        bind(run)
        target(*args)
    th = threading.Thread(target=wrapped, daemon=True)
    th.start()
    return th


class _Step:
    def __init__(self, run: Run | None, step_id: int, text: str):
        self.run, self.id, self.text = run, step_id, text
        self.t0 = time.time()
        self.closed = False

    def progress(self, text: str) -> None:
        if self.run:
            self.run.current = text
            _emit(self.run, "step_progress", step_id=self.id, text=text)

    def done(self, result: str = "") -> None:
        if self.closed or not self.run:
            self.closed = True
            return
        self.closed = True
        dur = round(time.time() - self.t0, 2)
        _emit(self.run, "step_done", step_id=self.id, text=self.text, dur=dur, result=result)
        _persist_event(self.run, f"{self.text}{' – ' + result if result else ''}")

    def fail(self, message: str) -> None:
        if self.closed or not self.run:
            self.closed = True
            return
        self.closed = True
        _emit(self.run, "step_error", step_id=self.id, text=self.text, dur=round(time.time() - self.t0, 2),
              message=str(message)[:300])


@contextmanager
def step(text: str, kind: str = "work", agent: str = ""):
    """Ein echter Arbeitsschritt. kind: search | fetch | think | scan | work (steuert die Orb-Animation)."""
    run = current()
    if not run:
        yield _Step(None, 0, text)
        return
    with _cond:
        run._step_seq += 1
        sid = run._step_seq
    run.steps += 1
    run.current = text
    _emit(run, "step_start", step_id=sid, text=text, kind=kind, agent=agent)
    st = _Step(run, sid, text)
    try:
        yield st
    except Exception as e:
        st.fail(str(e))
        raise
    finally:
        if not st.closed:
            st.done()


def source(url: str, title: str = "", date: str = "") -> None:
    """Eine Seite, die tatsächlich abgerufen wurde."""
    run = current()
    if not run or not url or url in run.sources:
        return
    run.sources.add(url)
    domain = urlparse(url).netloc.removeprefix("www.")
    _emit(run, "source", url=url, title=(title or domain)[:140], domain=domain, date=date)


def finish(summary: str = "", link: str = "", run: Run | None = None) -> None:
    run = run or current()
    if not run or run.status != "running":
        return
    run.status = "done"
    run.ended = time.time()
    run.current = ""
    if link:
        run.link = link
    _emit(run, "result", summary=summary, link=run.link, dur=round(run.ended - run.started, 1),
          steps=run.steps, sources=len(run.sources))
    _save(run)


def fail(message: str, run: Run | None = None) -> None:
    run = run or current()
    if not run or run.status != "running":
        return
    run.status = "error"
    run.ended = time.time()
    run.current = ""
    _emit(run, "error", message=str(message)[:300], dur=round(run.ended - run.started, 1))
    _persist_event(run, f"{run.title}: Fehler – {str(message)[:200]}", level="error")
    _save(run)


@contextmanager
def running(kind: str, title: str, run_id: str | None = None, link: str = "", agent: str = ""):
    """Run für einen synchronen Request: Ende/Fehler werden automatisch gemeldet."""
    token_run = start(kind, title, run_id, link, agent)
    try:
        yield token_run
    except Exception as e:
        detail = getattr(e, "detail", None) or str(e)
        fail(detail, token_run)
        raise
    finally:
        if token_run.status == "running":
            finish(run=token_run)
        bind(None)


def _save(run: Run) -> None:
    try:
        RUN_DIR.mkdir(parents=True, exist_ok=True)
        (RUN_DIR / f"{run.id}.json").write_text(
            json.dumps({**run.summary(), "events": run.events}, ensure_ascii=False), encoding="utf-8")
    except OSError:
        pass


def get(run_id: str) -> Run | None:
    run = RUNS.get(run_id)
    if run:
        return run
    f = RUN_DIR / f"{run_id}.json"
    if f.exists():  # abgeschlossener Run aus früherer Sitzung
        d = json.loads(f.read_text(encoding="utf-8"))
        run = Run(d["id"], d["kind"], d["title"], d.get("link", ""), d.get("agent", ""))
        run.status, run.started, run.ended, run.events = d["status"], d["started"], d["ended"], d["events"]
        run.steps = d.get("steps", 0)
        run.sources = {e["url"] for e in run.events if e["type"] == "source"}
        return run
    return None


def publish_feed(item: dict) -> None:
    """Neuer Eintrag im Aktivitäts-Feed -> globaler Stream (kein eigener Run)."""
    global _seq
    with _cond:
        _seq += 1
        GLOBAL.append({"seq": _seq, "type": "feed", "item": item})
        del GLOBAL[:-500]
        _cond.notify_all()


def global_seq() -> int:
    return _seq


def active() -> list[dict]:
    return [r.summary() for r in RUNS.values() if r.status == "running"]


def wait(predicate, timeout: float) -> None:
    with _cond:
        _cond.wait_for(predicate, timeout=timeout)
