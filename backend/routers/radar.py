import json
from datetime import timezone

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from sqlmodel import Session, select

import geo
import llm
import radar
from agents import matcher
from db import Application, Job, Tracker, engine
from routers.dashboard import _domain
from sources import DEFAULT_SOURCES, SOURCES

router = APIRouter(prefix="/api", tags=["Stellen-Radar"])


@router.get("/sources")
def list_sources():
    return [{"id": k, "label": v["label"], "region": v.get("region", ""), "default": k in DEFAULT_SOURCES} for k, v in SOURCES.items()]


class TrackerIn(BaseModel):
    name: str
    keywords: str = ""
    field: str = ""
    company_size: str = ""
    location: str = ""
    contract_type: str = ""
    portals: str = ",".join(DEFAULT_SOURCES)


def _tracker_out(s: Session, t: Tracker) -> dict:
    jobs = s.exec(select(Job.match_score).where(Job.tracker_id == t.id)).all()
    return {
        **t.model_dump(),
        "job_count": len(jobs),
        "top_count": sum(1 for x in jobs if x is not None and x >= 70),
        "run": radar.status(t.id),
    }


@router.get("/trackers")
def list_trackers():
    with Session(engine) as s:
        return [_tracker_out(s, t) for t in s.exec(select(Tracker).order_by(Tracker.id)).all()]


@router.post("/trackers")
def create_tracker(body: TrackerIn):
    with Session(engine) as s:
        t = Tracker(**body.model_dump())
        s.add(t)
        s.commit()
        s.refresh(t)
        return _tracker_out(s, t)


@router.put("/trackers/{tracker_id}")
def update_tracker(tracker_id: int, body: TrackerIn):
    with Session(engine) as s:
        t = s.get(Tracker, tracker_id)
        if not t:
            raise HTTPException(404, "Tracker nicht gefunden")
        for k, v in body.model_dump().items():
            setattr(t, k, v)
        s.add(t)
        s.commit()
        s.refresh(t)
        return _tracker_out(s, t)


@router.delete("/trackers/{tracker_id}")
def delete_tracker(tracker_id: int):
    with Session(engine) as s:
        t = s.get(Tracker, tracker_id)
        if not t:
            raise HTTPException(404, "Tracker nicht gefunden")
        applied = set(s.exec(select(Application.job_id)).all())
        for j in s.exec(select(Job).where(Job.tracker_id == tracker_id)).all():
            if j.id in applied:
                j.tracker_id = None  # Stelle mit Bewerbung bleibt erhalten
                s.add(j)
            else:
                s.delete(j)
        s.delete(t)
        s.commit()
    return {"ok": True}


@router.post("/trackers/{tracker_id}/run")
def run_tracker(tracker_id: int, rescore: bool = False, run_id: str = ""):
    with Session(engine) as s:
        if not s.get(Tracker, tracker_id):
            raise HTTPException(404, "Tracker nicht gefunden")
    return radar.start(tracker_id, rescore, run_id)


@router.get("/trackers/{tracker_id}/status")
def tracker_status(tracker_id: int):
    return radar.status(tracker_id)


@router.get("/trackers/{tracker_id}/jobs")
def tracker_jobs(tracker_id: int):
    with Session(engine) as s:
        apps = {a.job_id: a for a in s.exec(select(Application)).all()}
        jobs = s.exec(select(Job).where(Job.tracker_id == tracker_id)).all()
        out = []
        for j in jobs:
            d = j.model_dump(exclude={"description", "match_parts_json", "keywords_json"})
            d["has_description"] = bool(j.description)
            d["parts"] = json.loads(j.match_parts_json or "{}")
            d["created_at"] = _iso(j.created_at)
            d["domain"] = _domain(j.company)
            pos = geo.lookup(j.location)
            d["lat"], d["lng"] = pos if pos else (None, None)
            a = apps.get(j.id)
            d["application"] = {"id": a.id, "status": a.status} if a else None
            out.append(d)
    out.sort(key=lambda d: (d["match_score"] is None, -(d["match_score"] or 0)))
    return out


def _iso(dt):
    if not dt:
        return None
    return (dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)).isoformat()


@router.get("/jobs/{job_id}")
def get_job(job_id: int):
    with Session(engine) as s:
        j = s.get(Job, job_id)
        if not j:
            raise HTTPException(404, "Stelle nicht gefunden")
        return j.model_dump()


@router.get("/jobs/{job_id}/keywords")
def job_keywords(job_id: int):
    """Schlüsselwörter der Anzeige (einmal per KI extrahiert, dann gespeichert)."""
    with Session(engine) as s:
        j = s.get(Job, job_id)
        if not j:
            raise HTTPException(404, "Stelle nicht gefunden")
        if j.keywords_json:
            return {"keywords": json.loads(j.keywords_json)}
        try:
            kws = matcher.extract_keywords(j.model_dump())
        except llm.LLMError:
            return {"keywords": []}
        j.keywords_json = json.dumps(kws, ensure_ascii=False)
        s.add(j)
        s.commit()
        return {"keywords": kws}

