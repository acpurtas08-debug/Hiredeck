from fastapi import APIRouter, HTTPException
from sqlmodel import Session, select

import mail_sync
import runs
from db import Mail, engine

router = APIRouter(prefix="/api/mail", tags=["Gmail-Sync"])


@router.get("/status")
def status():
    return mail_sync.status()


@router.post("/connect")
def connect():
    """Startet den Google-Login im Standardbrowser (lokaler OAuth-Flow, Scope gmail.readonly)."""
    res = mail_sync.connect()
    if not res.get("ok"):
        raise HTTPException(400, res["error"])
    return mail_sync.status()


@router.post("/disconnect")
def disconnect():
    mail_sync.disconnect()
    return mail_sync.status()


@router.post("/sync")
def sync(days: int = 90, run_id: str = ""):
    with runs.running("gmail", "Gmail-Sync", run_id or None, link="/bewerbungen", agent="Gmail-Sync"):
        res = mail_sync.sync(days=days)
        if res.get("error"):
            runs.fail(res["error"])
        else:
            runs.finish(f"{res.get('new', 0)} neue Mails geprüft · {res.get('relevant', 0)} relevant")
    if res.get("error"):
        raise HTTPException(409, res["error"])
    return res


@router.post("/import")
def import_mails():
    """Bewerbungen aus Mails ohne Zuordnung ins Kanban übernehmen (z. B. vor dem Cockpit verschickte)."""
    return mail_sync.import_unassigned()


@router.get("")
def list_mails(application_id: int | None = None, limit: int = 50):
    with Session(engine) as s:
        q = select(Mail).where(Mail.relevant == True)  # noqa: E712
        if application_id:
            q = q.where(Mail.application_id == application_id)
        return [m.model_dump() for m in s.exec(q.order_by(Mail.id.desc()).limit(limit)).all()]
