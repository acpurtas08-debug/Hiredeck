"""Agenten-Aktivität: kleine Hilfsfunktion, mit der jeder Agent ein Ereignis in agent_events schreibt."""
from sqlmodel import Session

from db import AgentEvent, engine


def log(agent: str, text: str, link: str = "") -> None:
    """Fehler beim Protokollieren dürfen nie den eigentlichen Ablauf stören."""
    try:
        with Session(engine) as s:
            s.add(AgentEvent(agent=agent, text=text[:300], link=link))
            s.commit()
    except Exception:  # noqa: BLE001
        pass
