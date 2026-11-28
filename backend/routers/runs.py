"""Live-Schritte der Agenten per Server-Sent Events."""
import json
import time

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse

import runs

router = APIRouter(prefix="/api/runs", tags=["runs"])
SSE_HEADERS = {"Cache-Control": "no-cache", "X-Accel-Buffering": "no", "Connection": "keep-alive"}


def _sse(data: dict, event: str | None = None) -> str:
    return (f"event: {event}\n" if event else "") + f"data: {json.dumps(data, ensure_ascii=False)}\n\n"


@router.get("/active")
def active():
    return runs.active()


@router.get("/stream")
def global_stream():
    """Alle Events aller Läufe + neue Feed-Einträge (Command Center). Startet bei 'jetzt'."""
    def gen():
        seq = runs.global_seq()
        yield _sse({"type": "hello", "active": runs.active()})
        last_ping = time.time()
        while True:
            runs.wait(lambda: runs.global_seq() > seq, timeout=15)
            new = [e for e in list(runs.GLOBAL) if e["seq"] > seq]
            for e in new:
                yield _sse(e)
            if new:
                seq = new[-1]["seq"]
            if time.time() - last_ping > 14:
                last_ping = time.time()
                yield ": ping\n\n"
    return StreamingResponse(gen(), media_type="text/event-stream", headers=SSE_HEADERS)


@router.get("/{run_id}")
def get_run(run_id: str):
    run = runs.get(run_id)
    if not run:
        raise HTTPException(404, "Lauf nicht gefunden")
    return {**run.summary(), "events": run.events}


@router.get("/{run_id}/events")
def run_events(run_id: str):
    """Spielt alle bisherigen Events ab und streamt neue bis zum Ende des Laufs.
    Der Lauf darf erst kurz NACH dem Verbindungsaufbau starten (run_id vom Frontend erzeugt)."""
    def gen():
        deadline = time.time() + 60
        run = runs.get(run_id)
        while not run:
            if time.time() > deadline:
                yield _sse({"type": "missing"}, "end")
                return
            runs.wait(lambda: run_id in runs.RUNS, timeout=2)
            run = runs.get(run_id)
            if not run:
                yield ": waiting\n\n"
        idx = 0
        while True:
            runs.wait(lambda: len(run.events) > idx or run.status != "running", timeout=15)
            new = run.events[idx:]
            idx += len(new)
            for e in new:
                yield _sse(e)
            if run.status != "running" and idx >= len(run.events):
                yield _sse({"type": "closed"}, "end")
                return
            if not new:
                yield ": ping\n\n"
    return StreamingResponse(gen(), media_type="text/event-stream", headers=SSE_HEADERS)
