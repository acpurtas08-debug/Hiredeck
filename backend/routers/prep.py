"""Bereich "Interview-Vorbereitung": pro Stelle ein Briefing mit Quellen, Fragen, Story-Bank, Lernkarten."""
import json

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlmodel import Session, select

import documents
import events
import llm
import profile_store
import runs
from agents import prep as prep_agent
from config import DATA_DIR
from db import Application, InterviewPrepDoc, Job, Mail, engine, utcnow
from routers.dashboard import _domain
from routers.interviews import _load_posting
from routers.interviews import options as interview_options

router = APIRouter(prefix="/api/prep", tags=["prep"])


def _total(data: dict) -> int:
    cl = data.get("checklist") or {}
    return (len(data.get("questions") or []) + len(data.get("flashcards") or []) + len(data.get("stories") or [])
            + sum(len(cl.get(k) or []) for k in ("documents", "read_before", "other")))


def _pct(data: dict, progress: dict) -> int:
    total = _total(data)
    done = sum(1 for k, v in progress.items() if v in (True, "known", "done"))
    return min(100, round(done / total * 100)) if total else 0


def _gmail_invite(s: Session, job_id: int) -> dict | None:
    """Interview-Einladung aus dem Gmail-Sync zu dieser Stelle (falls vorhanden)."""
    app_ids = [a.id for a in s.exec(select(Application).where(Application.job_id == job_id)).all()]
    if not app_ids:
        return None
    m = s.exec(select(Mail).where(Mail.application_id.in_(app_ids), Mail.category == "Interview-Einladung")
               .order_by(Mail.id.desc())).first()
    return {"subject": m.subject, "received_at": m.received_at, "summary": m.summary} if m else None


def _out(s: Session, p: InterviewPrepDoc, full: bool = True) -> dict:
    j = s.get(Job, p.job_id)
    data = json.loads(p.data_json or "{}")
    progress = json.loads(p.progress_json or "{}")
    d = {
        "id": p.id, "job_id": p.job_id, "status": p.status, "run_id": p.run_id, "error": p.error,
        "interview_date": p.interview_date, "updated_at": p.updated_at.isoformat() if p.updated_at else None,
        "progress_pct": _pct(data, progress),
        "job": {"id": j.id, "company": j.company, "title": j.title, "location": j.location, "url": j.url,
                "portal": j.portal, "match_score": j.match_score, "domain": _domain(j.company)} if j else {},
    }
    if full:
        d.update(data=data, progress=progress, gmail_invite=_gmail_invite(s, p.job_id))
    return d


@router.get("/options")
def options():
    return interview_options()


@router.get("")
def list_preps():
    with Session(engine) as s:
        rows = s.exec(select(InterviewPrepDoc).order_by(InterviewPrepDoc.updated_at.desc())).all()
        return [_out(s, p, full=False) for p in rows]


class PrepIn(BaseModel):
    job_id: int
    run_id: str = ""


@router.post("")
def create_prep(body: PrepIn):
    """Neue Vorbereitung – oder bestehende für dieselbe Stelle aktualisieren (Fortschritt bleibt)."""
    profile, _, _ = profile_store.load()
    if not profile:
        raise HTTPException(400, "Kein Profil vorhanden. Bitte zuerst unter „Profil“ den CV analysieren.")
    with Session(engine, expire_on_commit=False) as s:
        j = s.get(Job, body.job_id)
        if not j:
            raise HTTPException(404, "Stelle nicht gefunden")
        p = s.exec(select(InterviewPrepDoc).where(InterviewPrepDoc.job_id == j.id)).first()
        if p and p.status == "preparing" and p.run_id in runs.RUNS and runs.RUNS[p.run_id].status == "running":
            return _out(s, p)  # läuft schon
        p = p or InterviewPrepDoc(job_id=j.id)
        p.status, p.error, p.updated_at = "preparing", "", utcnow()
        s.add(p)
        s.commit()
        s.refresh(p)
        run = runs.start("prep", f"Interview-Vorbereitung für {j.company}", body.run_id or None,
                         link=f"/vorbereitung/{p.id}", agent="Recherche")
        p.run_id = run.id
        s.add(p)
        s.commit()
        pid = p.id
        out = _out(s, p)
    runs.thread(_run, (pid,), run)
    runs.bind(None)
    return out


def _run(pid: int) -> None:
    profile, goals, _ = profile_store.load()
    with Session(engine, expire_on_commit=False) as s:
        p = s.get(InterviewPrepDoc, pid)
        j = s.get(Job, p.job_id)
        try:
            _load_posting(s, j)
            data = prep_agent.run(j.model_dump(), profile, goals)
            p.data_json = json.dumps(data, ensure_ascii=False)
            p.status = "ready"
            p.updated_at = utcnow()
            s.add(p)
            s.commit()
            n_src = len(data["sources"]) - 1
            fc = data.get("factcheck") or {}
            events.log("Recherche", f"Vorbereitung {j.company}: {n_src} Quellen gelesen, {len(data['questions'])} Fragen, "
                                    f"{len(fc.get('removed') or [])} unbelegte Aussagen entfernt", f"/vorbereitung/{pid}")
            runs.finish(f"Vorbereitung fertig · {n_src} Quellen · {len(data['questions'])} Fragen · {len(data['flashcards'])} Lernkarten",
                        f"/vorbereitung/{pid}")
        except Exception as e:  # noqa: BLE001
            p.status = "error"
            p.error = str(e)[:500]
            s.add(p)
            s.commit()
            runs.fail(str(e))


@router.get("/by-job/{job_id}")
def by_job(job_id: int):
    with Session(engine) as s:
        p = s.exec(select(InterviewPrepDoc).where(InterviewPrepDoc.job_id == job_id)).first()
        return _out(s, p, full=False) if p else None


@router.get("/{pid}")
def get_prep(pid: int):
    with Session(engine) as s:
        p = s.get(InterviewPrepDoc, pid)
        if not p:
            raise HTTPException(404, "Vorbereitung nicht gefunden")
        return _out(s, p)


class ProgressIn(BaseModel):
    key: str
    value: bool | str | None = None


@router.put("/{pid}/progress")
def set_progress(pid: int, body: ProgressIn):
    with Session(engine) as s:
        p = s.get(InterviewPrepDoc, pid)
        if not p:
            raise HTTPException(404, "Vorbereitung nicht gefunden")
        prog = json.loads(p.progress_json or "{}")
        if body.value in (None, False, ""):
            prog.pop(body.key, None)
        else:
            prog[body.key] = body.value
        p.progress_json = json.dumps(prog)
        s.add(p)
        s.commit()
        return {"progress": prog, "progress_pct": _pct(json.loads(p.data_json or "{}"), prog)}


class DateIn(BaseModel):
    interview_date: str = ""


@router.put("/{pid}/date")
def set_date(pid: int, body: DateIn):
    with Session(engine) as s:
        p = s.get(InterviewPrepDoc, pid)
        if not p:
            raise HTTPException(404, "Vorbereitung nicht gefunden")
        p.interview_date = body.interview_date[:10]
        s.add(p)
        s.commit()
        return {"interview_date": p.interview_date}


class PracticeIn(BaseModel):
    question: str
    sketch: str = ""
    answer: str


@router.post("/{pid}/practice")
def practice(pid: int, body: PracticeIn):
    if len(body.answer.strip()) < 5:
        raise HTTPException(400, "Antwort zu kurz.")
    try:
        return prep_agent.practice(body.question, body.sketch, body.answer)
    except llm.LLMError as e:
        raise HTTPException(503, str(e))


@router.get("/{pid}/pdf")
def prep_pdf(pid: int):
    with Session(engine) as s:
        p = s.get(InterviewPrepDoc, pid)
        if not p or p.status != "ready":
            raise HTTPException(404, "Noch keine fertige Vorbereitung.")
        j = s.get(Job, p.job_id)
        data = json.loads(p.data_json)
    path = DATA_DIR / "prep" / f"Vorbereitung_{pid}.pdf"
    path.parent.mkdir(parents=True, exist_ok=True)
    documents.prep_pdf(path, j.company, j.title, data)
    return FileResponse(path, filename=f"Interview-Vorbereitung_{documents._slug(j.company)}.pdf")


@router.delete("/{pid}")
def delete_prep(pid: int):
    with Session(engine) as s:
        p = s.get(InterviewPrepDoc, pid)
        if p:
            s.delete(p)
            s.commit()
    return {"ok": True}
