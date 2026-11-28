"""Agenten-Aktivität: kleine Hilfsfunktion, mit der jeder Agent ein Ereignis in agent_events schreibt.
Zusätzlich geht jedes Ereignis live an den globalen Event-Stream (Command Center per SSE)."""
from sqlmodel import Session

import runs
from db import AgentEvent, engine, utcnow


def log(agent: str, text: str, link: str = "") -> None:
    """Fehler beim Protokollieren dürfen nie den eigentlichen Ablauf stören."""
    run = runs.current()
    try:
        with Session(engine) as s:
            ev = AgentEvent(agent=agent, text=text[:300], link=link, run_id=run.id if run else "")
            s.add(ev)
            s.commit()
            s.refresh(ev)
            runs.publish_feed({"id": ev.id, "agent": agent, "text": ev.text, "link": link,
                               "run_id": ev.run_id, "level": "info", "created_at": utcnow().isoformat()})
    except Exception:  # noqa: BLE001
        pass
