"""Lesen/Schreiben des (einzigen) Profils."""
import json
from datetime import datetime

from sqlmodel import Session

from db import Profile, engine, utcnow

DEFAULT_GOALS = {
    "roles": ["M&A", "Investment Banking", "Private Equity", "Strategy Consulting"],
    "industries": ["Banking", "Beratung", "Private Equity"],
    "regions": ["DACH"],
    "timeframe": "",
    "company_size": [],
    "contract_types": ["Praktikum"],
    "rules": [
        "Kein Satz zu Sprachkenntnissen im Anschreiben.",
        "Nachname auf formalen Dokumenten: „Purtas“.",
    ],
}


def load() -> tuple[dict, dict, datetime | None]:
    with Session(engine) as s:
        p = s.get(Profile, 1)
        if not p:
            return {}, dict(DEFAULT_GOALS), None
        goals = {**DEFAULT_GOALS, **json.loads(p.goals_json or "{}")}
        return json.loads(p.data_json or "{}"), goals, p.updated_at


def save(data: dict | None = None, goals: dict | None = None) -> None:
    with Session(engine) as s:
        p = s.get(Profile, 1) or Profile(id=1, goals_json=json.dumps(DEFAULT_GOALS, ensure_ascii=False))
        if data is not None:
            p.data_json = json.dumps(data, ensure_ascii=False)
        if goals is not None:
            p.goals_json = json.dumps(goals, ensure_ascii=False)
        p.updated_at = utcnow()
        s.add(p)
        s.commit()
