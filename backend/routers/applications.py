"""Bewerbungen: anlegen, Unterlagen generieren, bearbeiten, freigeben, Kanban-Status, Autofill-Paket."""
import json
import shutil

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlmodel import Session, select

import documents
import events
import settings_store
import llm
import profile_store
import runs
from agents import writer
from config import DATA_DIR
from db import STATUSES, Application, Job, engine, utcnow
from sources.details import fetch_description

router = APIRouter(prefix="/api/applications", tags=["Bewerbungen"])
APP_DIR = DATA_DIR / "applications"


def _out(a: Application, j: Job | None, full: bool = False) -> dict:
    d = a.model_dump(exclude={"cover_letter", "cv_json", "changes_json", "fact_check_json", "files_json", "autofill_json"})
    d["has_documents"] = bool(a.cover_letter)
    d["files"] = json.loads(a.files_json or "{}")
    d["autofill"] = json.loads(a.autofill_json or "[]")
    if full:
        d["cover_letter"] = json.loads(a.cover_letter) if a.cover_letter else None
        d["cv"] = json.loads(a.cv_json or "{}") or None
        d["changes"] = json.loads(a.changes_json or "[]")
        d["fact_check"] = json.loads(a.fact_check_json or "{}")
    d["job"] = j.model_dump(exclude=(set() if full else {"description"}) | {"match_parts_json", "keywords_json"}) if j else None
    if j:
        from routers.dashboard import _domain

        d["job"]["domain"] = _domain(j.company)
    return d


def _load(s: Session, app_id: int) -> tuple[Application, Job | None]:
    a = s.get(Application, app_id)
    if not a:
        raise HTTPException(404, "Bewerbung nicht gefunden")
    return a, s.get(Job, a.job_id) if a.job_id else None


@router.get("")
def list_applications():
    with Session(engine) as s:
        rows = s.exec(select(Application, Job).join(Job, Job.id == Application.job_id, isouter=True)).all()
        return [_out(a, j) for a, j in rows]


class ApplicationIn(BaseModel):
    job_id: int


@router.post("")
def create_application(body: ApplicationIn):
    with Session(engine) as s:
        j = s.get(Job, body.job_id)
        if not j:
            raise HTTPException(404, "Stelle nicht gefunden")
        a = s.exec(select(Application).where(Application.job_id == body.job_id)).first()
        if not a:
            a = Application(job_id=body.job_id, status="In Vorbereitung")
            s.add(a)
            s.commit()
            s.refresh(a)
        return _out(a, j)


@router.get("/{app_id}")
def get_application(app_id: int):
    with Session(engine) as s:
        return _out(*_load(s, app_id), full=True)


@router.post("/{app_id}/generate")
def generate(app_id: int, run_id: str = ""):
    profile, goals, _ = profile_store.load()
    if not profile:
        raise HTTPException(400, "Kein Profil vorhanden. Bitte zuerst unter „Profil“ den CV analysieren.")
    with Session(engine) as s:
        _, j0 = _load(s, app_id)
        company = j0.company if j0 else "Bewerbung"
    with runs.running("application", f"Unterlagen für {company}", run_id or None,
                      link=f"/bewerbungen/{app_id}", agent="Schreiber"):
        res = _generate(app_id, profile, goals)
        runs.finish(f"Anschreiben und Lebenslauf für {company} fertig")
        return res


def _generate(app_id: int, profile: dict, goals: dict):
    with Session(engine, expire_on_commit=False) as s:
        a, j = _load(s, app_id)
        if not j:
            raise HTTPException(400, "Zur Bewerbung gehört keine Stelle.")
        # Volltext der Anzeige nachladen (LinkedIn/jobs.ch liefern in der Suche nur Vorschauen)
        with runs.step(f"Lade Stellenanzeige ({j.portal})", kind="fetch", agent="Schreiber") as st:
            desc = fetch_description(j.portal, j.url, j.description)
            if desc != j.description:
                j.description = desc
                s.add(j)
                s.commit()
                if j.url:
                    runs.source(j.url, f"Stellenanzeige: {j.title}")
            st.done(f"{len(j.description or '')} Zeichen")
        job = j.model_dump()
        try:
            draft = writer.generate(profile, goals, job)
        except llm.LLMError as e:
            raise HTTPException(503, str(e))
        check = writer.fact_check(profile, goals, job, draft)
        a.cover_letter = json.dumps(draft.get("cover_letter") or {}, ensure_ascii=False)
        a.cv_json = json.dumps(draft.get("cv") or {}, ensure_ascii=False)
        a.language = draft.get("language") or "de"
        a.changes_json = json.dumps(draft.get("changes") or [], ensure_ascii=False)
        a.fact_check_json = json.dumps(check, ensure_ascii=False)
        a.files_json = "{}"
        a.approved = False
        if a.status in ("Entdeckt", "Freigegeben"):
            a.status = "In Vorbereitung"
        a.updated_at = utcnow()
        s.add(a)
        s.commit()
        shutil.rmtree(APP_DIR / str(app_id), ignore_errors=True)
        link = f"/bewerbungen/{app_id}"
        events.log("Schreiber", f"Anschreiben + Lebenslauf für {j.company} erstellt", link)
        _log_check(check, j.company, link)
        return _out(a, j, full=True)


def _log_check(check: dict, company: str, link: str) -> None:
    n = len(check.get("issues") or [])
    if check.get("error"):
        events.log("Faktencheck", f"{company}: Prüfung nicht verfügbar", link)
    elif n:
        events.log("Faktencheck", f"Unterlagen {company}: {n} Aussage(n) ohne Beleg im Profil markiert", link)
    else:
        events.log("Faktencheck", f"Unterlagen {company}: alle Aussagen belegt", link)


class ApplicationUpdate(BaseModel):
    cover_letter: dict | None = None
    cv: dict | None = None
    status: str | None = None


@router.put("/{app_id}")
def update_application(app_id: int, body: ApplicationUpdate):
    with Session(engine, expire_on_commit=False) as s:
        a, j = _load(s, app_id)
        content_changed = False
        if body.cover_letter is not None:
            a.cover_letter = json.dumps(body.cover_letter, ensure_ascii=False)
            content_changed = True
        if body.cv is not None:
            a.cv_json = json.dumps(body.cv, ensure_ascii=False)
            content_changed = True
        if content_changed and a.approved:
            # Inhalt geändert -> alte Freigabe und Dateien sind ungültig
            a.approved = False
            a.files_json = "{}"
            shutil.rmtree(APP_DIR / str(app_id), ignore_errors=True)
            if a.status == "Freigegeben":
                a.status = "In Vorbereitung"
        if body.status is not None:
            if body.status not in STATUSES:
                raise HTTPException(400, f"Unbekannter Status: {body.status}")
            if body.status != a.status:
                events.log("Pipeline", f"{j.company if j else 'Bewerbung'}: Status {a.status} → {body.status}", f"/bewerbungen/{app_id}")
            a.status = body.status
        a.updated_at = utcnow()
        s.add(a)
        s.commit()
        return _out(a, j, full=True)


@router.post("/{app_id}/check")
def recheck(app_id: int):
    profile, goals, _ = profile_store.load()
    with Session(engine, expire_on_commit=False) as s:
        a, j = _load(s, app_id)
        if not a.cover_letter:
            raise HTTPException(400, "Noch keine Unterlagen generiert.")
        draft = {"cover_letter": json.loads(a.cover_letter), "cv": json.loads(a.cv_json or "{}")}
        check = writer.fact_check(profile, goals, j.model_dump() if j else {}, draft)
        a.fact_check_json = json.dumps(check, ensure_ascii=False)
        s.add(a)
        s.commit()
        _log_check(check, j.company if j else "Bewerbung", f"/bewerbungen/{app_id}")
        return _out(a, j, full=True)


@router.post("/{app_id}/approve")
def approve(app_id: int):
    profile, _, _ = profile_store.load()
    with Session(engine, expire_on_commit=False) as s:
        a, j = _load(s, app_id)
        if not a.cover_letter:
            raise HTTPException(400, "Noch keine Unterlagen generiert.")
        files = documents.render_all(
            APP_DIR / str(app_id),
            settings_store.mask_personal(profile.get("personal", {})),
            json.loads(a.cover_letter),
            json.loads(a.cv_json or "{}"),
            j.company if j else "",
            j.location if j else "",
            a.language or "de",
        )
        a.files_json = json.dumps(files, ensure_ascii=False)
        a.approved = True
        if a.status in ("Entdeckt", "In Vorbereitung"):
            a.status = "Freigegeben"
        a.updated_at = utcnow()
        s.add(a)
        s.commit()
        events.log("Schreiber", f"{j.company if j else 'Bewerbung'} freigegeben – PDF und DOCX erzeugt", f"/bewerbungen/{app_id}")
        return _out(a, j, full=True)


@router.get("/{app_id}/files/{kind}")
def download(app_id: int, kind: str, inline: bool = False):
    with Session(engine) as s:
        a, _ = _load(s, app_id)
        name = json.loads(a.files_json or "{}").get(kind)
    path = APP_DIR / str(app_id) / (name or "")
    if not name or not path.exists():
        raise HTTPException(404, "Datei nicht vorhanden – erst freigeben.")
    if inline:
        return FileResponse(path, media_type="application/pdf", headers={"Content-Disposition": f'inline; filename="{name}"'})
    return FileResponse(path, filename=name)


@router.get("/{app_id}/autofill")
def autofill(app_id: int, request: Request):
    """Paket für die Chrome-Erweiterung. Nur nach Freigabe verfügbar."""
    profile, _, _ = profile_store.load()
    with Session(engine) as s:
        a, j = _load(s, app_id)
        if not a.approved:
            raise HTTPException(409, "Bewerbung ist noch nicht freigegeben.")
        letter = json.loads(a.cover_letter)
        files = json.loads(a.files_json or "{}")
    p = settings_store.mask_personal(profile.get("personal", {}))
    base = str(request.base_url).rstrip("/")
    return {
        "application_id": app_id,
        "demo_mode": settings_store.demo_mode(),
        "job": {"title": j.title, "company": j.company, "url": j.url} if j else None,
        "fields": {
            "first_name": p.get("first_name", ""),
            "last_name": p.get("last_name", ""),
            "full_name": f"{p.get('first_name', '')} {p.get('last_name', '')}".strip(),
            "email": p.get("email", ""),
            "phone": p.get("phone", ""),
            "address": p.get("address", ""),
            "city": p.get("city", ""),
            "country": p.get("country", ""),
            "linkedin": p.get("linkedin", ""),
        },
        "motivation": "\n\n".join(letter.get("paragraphs", [])),
        "cover_letter_text": "\n\n".join(
            [letter.get("salutation", ""), *letter.get("paragraphs", []), letter.get("closing", "")]
        ),
        "files": {k: {"name": v, "url": f"{base}/api/applications/{app_id}/files/{k}"} for k, v in files.items()},
    }


class AutofillReport(BaseModel):
    filled: int = 0
    ai: int = 0
    files: int = 0
    url: str = ""
    title: str = ""


@router.post("/{app_id}/autofill-report")
def autofill_report(app_id: int, body: AutofillReport):
    """Rückmeldung der Chrome-Erweiterung nach dem Ausfüllen (sichtbar in Feed + Verlauf)."""
    from urllib.parse import urlparse

    host = urlparse(body.url).netloc.replace("www.", "") or "Bewerbungsseite"
    with Session(engine, expire_on_commit=False) as s:
        a, j = _load(s, app_id)
        hist = json.loads(a.autofill_json or "[]")
        hist.append({"at": utcnow().isoformat(), "filled": body.filled, "ai": body.ai, "files": body.files,
                     "host": host, "title": body.title[:120]})
        a.autofill_json = json.dumps(hist[-20:], ensure_ascii=False)
        s.add(a)
        s.commit()
    ai = f", {body.ai} per KI zugeordnet" if body.ai else ""
    events.log("Autofill", f"{j.company if j else 'Bewerbung'}: {body.filled} Felder{ai} + {body.files} PDF(s) auf {host} eingetragen – Absenden durch dich",
               f"/bewerbungen/{app_id}")
    return {"ok": True}


@router.delete("/{app_id}")
def delete_application(app_id: int):
    with Session(engine) as s:
        a, _ = _load(s, app_id)
        s.delete(a)
        s.commit()
    shutil.rmtree(APP_DIR / str(app_id), ignore_errors=True)
    return {"ok": True}
