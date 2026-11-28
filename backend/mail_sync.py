"""Gmail-Sync (read-only): neue Mails holen, klassifizieren, Bewerbungsstatus aktualisieren.

OAuth "Desktop App": credentials.json aus der Google Cloud Console liegt in data/,
das Token nach der Anmeldung in data/token.json. Beides ist nicht im Repo.
"""
import base64
import json
import threading
import time
from datetime import datetime, timezone
from pathlib import Path

from sqlmodel import Session, select

import events
import runs
import llm
import settings_store
from agents import mail_classifier
from config import DATA_DIR, ROOT_DIR, GMAIL_CREDENTIALS_PATH
from db import STATUSES, Application, Job, Mail, engine, utcnow
from sources.details import html_to_text

SCOPES = ["https://www.googleapis.com/auth/gmail.readonly"]
TOKEN_PATH = DATA_DIR / "token.json"
STATE_PATH = DATA_DIR / "mail_state.json"
_p = Path(GMAIL_CREDENTIALS_PATH or "data/credentials.json")
CREDS_PATH = _p if _p.is_absolute() else ROOT_DIR / _p

# Welche Kategorie welchen Status auslöst – nur vorwärts, nie zurück
TARGET = {"Eingangsbestätigung": "Abgeschickt", "Interview-Einladung": "Interview", "Online-Test": "Interview",
          "Angebot": "Angebot", "Absage": "Absage"}
_connect = {"state": "idle", "error": "", "url": ""}
GMAIL_TERMS = " OR ".join([
    "Bewerbung", "Bewerbungsunterlagen", "Vorstellungsgespräch", "Kennenlerngespräch", "Absage", "Zusage", "Praktikum",
    "application", "applying", "applied", "interview", "assessment", "candidate", "candidacy", "\"online test\"",
    "HireVue", "\"thank you for your interest\"", "\"unfortunately\"", "\"offer letter\"", "recruiting", "Kandidat",
])
_sync_lock = threading.Lock()


def _state() -> dict:
    return json.loads(STATE_PATH.read_text(encoding="utf-8")) if STATE_PATH.exists() else {}


def _save_state(**kw) -> None:
    s = _state()
    s.update(kw)
    STATE_PATH.write_text(json.dumps(s, ensure_ascii=False), encoding="utf-8")


def _creds():
    from google.auth.transport.requests import Request
    from google.oauth2.credentials import Credentials

    if not TOKEN_PATH.exists():
        return None
    creds = Credentials.from_authorized_user_file(str(TOKEN_PATH), SCOPES)
    if creds and creds.expired and creds.refresh_token:
        creds.refresh(Request())
        TOKEN_PATH.write_text(creds.to_json(), encoding="utf-8")
    return creds if creds and creds.valid else None


def status() -> dict:
    connected = False
    try:
        connected = _creds() is not None
    except Exception:  # noqa: BLE001  abgelaufenes/ungültiges Token
        connected = False
    s = _state()
    return {
        "credentials_file": CREDS_PATH.exists(),
        "connected": connected,
        "email": settings_store.DEMO_PERSONAL["email"] if settings_store.demo_mode() and s.get("email") else s.get("email"),
        "last_sync": s.get("last_sync"),
        "connect_state": _connect["state"],
        "connect_error": _connect["error"],
        "auth_url": _connect["url"] if _connect["state"] == "running" else "",
    }


OAUTH_PORT = 8089  # fester Port für die Rückleitung von Google (Loopback, nur lokal)


def _run_oauth() -> None:
    from google_auth_oauthlib.flow import InstalledAppFlow

    class _Flow(InstalledAppFlow):
        # Anmelde-URL abfangen, damit das Cockpit sie als Link anzeigen kann
        def authorization_url(self, **kw):
            url, state = super().authorization_url(**kw)
            _connect["url"] = url
            return url, state

    try:
        flow = _Flow.from_client_secrets_file(str(CREDS_PATH), SCOPES)
        # Kein automatisches Browserfenster (aus dem Hintergrundprozess unzuverlässig) – der Nutzer
        # öffnet den Link selbst; Google leitet danach auf 127.0.0.1:8089 zurück.
        creds = flow.run_local_server(host="127.0.0.1", bind_addr="127.0.0.1", port=OAUTH_PORT, open_browser=False,
                                      timeout_seconds=900, authorization_prompt_message="",
                                      success_message="Gmail verbunden. Du kannst dieses Fenster schliessen und zum Cockpit zurückkehren.")
        TOKEN_PATH.write_text(creds.to_json(), encoding="utf-8")
        from googleapiclient.discovery import build

        profile = build("gmail", "v1", credentials=creds, cache_discovery=False).users().getProfile(userId="me").execute()
        _save_state(email=profile.get("emailAddress"))
        _connect.update(state="done", error="", url="")
    except Exception as e:  # noqa: BLE001
        _connect.update(state="error", error=str(e)[:300], url="")


def connect() -> dict:
    if not CREDS_PATH.exists():
        return {"ok": False, "error": f"OAuth-Datei fehlt: {CREDS_PATH}. Siehe README, Abschnitt Gmail."}
    if _connect["state"] == "running":
        return {"ok": True}
    _connect.update(state="running", error="", url="")
    threading.Thread(target=_run_oauth, daemon=True).start()
    for _ in range(30):  # kurz warten, bis die Anmelde-URL feststeht
        if _connect["url"] or _connect["state"] != "running":
            break
        time.sleep(0.1)
    return {"ok": True}


def disconnect() -> None:
    TOKEN_PATH.unlink(missing_ok=True)
    _save_state(email=None)


def _body(payload: dict) -> str:
    """Text aus einer Gmail-Nachricht (text/plain bevorzugt, sonst HTML)."""
    plain, html = [], []

    def walk(p):
        mime = p.get("mimeType", "")
        data = p.get("body", {}).get("data")
        if data:
            txt = base64.urlsafe_b64decode(data + "==").decode("utf-8", errors="ignore")
            (plain if mime == "text/plain" else html if mime == "text/html" else []).append(txt)
        for sub in p.get("parts", []) or []:
            walk(sub)

    walk(payload)
    return ("\n".join(plain) if plain else html_to_text("\n".join(html)))[:6000]


def _apps(s: Session) -> list[dict]:
    rows = s.exec(select(Application, Job).join(Job, Job.id == Application.job_id)).all()
    return [{"id": a.id, "company": j.company, "title": j.title, "status": a.status} for a, j in rows]


def _new_status(current: str, category: str) -> str | None:
    target = TARGET.get(category)
    if not target or target == current:
        return None
    if target in ("Absage", "Angebot"):
        return target
    # Abgeschickt/Interview nur vorwärts (nicht nach Absage/Angebot zurück)
    if current in ("Absage", "Angebot"):
        return None
    return target if STATUSES.index(target) > STATUSES.index(current) else None


def process(mails: list[dict], persist: bool = True, progress=None) -> dict:
    """Klassifiziert Mails und aktualisiert Bewerbungen. persist=False: Trockenlauf (Tests)."""
    result = {"checked": 0, "relevant": 0, "updates": [], "mails": []}
    with Session(engine) as s:
        apps = _apps(s)
        for m in mails:
            result["checked"] += 1
            if progress:
                progress.progress(f"Klassifiziere Mails … {result['checked']}/{len(mails)}")
            row = {"gmail_id": m["id"], "sender": m.get("from", ""), "subject": m.get("subject", ""),
                   "received_at": m.get("date", ""), "snippet": (m.get("snippet") or "")[:300]}
            if not mail_classifier.is_candidate(m, apps):
                if persist:
                    s.add(Mail(**row))
                continue
            try:
                c = mail_classifier.classify(m, apps)
            except llm.LLMError:
                continue  # nächster Sync versucht es erneut
            app = None
            if c.get("application_match"):
                app = next((a for a in apps if a["company"].lower() == str(c["application_match"]).lower()), None)
            app = app or (mail_classifier.match_application(m, apps) if c["category"] != "Sonstiges" else None)
            change = ""
            if app:
                new = _new_status(app["status"], c["category"])
                if new:
                    change = f"{app['status']} → {new}"
                    result["updates"].append({"company": app["company"], "change": change, "category": c["category"], "subject": row["subject"]})
                    if persist:
                        events.log("Gmail-Sync", f"{c['category']} von {app['company']} erkannt → Status „{new}“", f"/bewerbungen/{app['id']}")
                        a = s.get(Application, app["id"])
                        a.status = new
                        a.updated_at = utcnow()
                        s.add(a)
                    app["status"] = new
            relevant = c["category"] != "Sonstiges"
            result["relevant"] += int(relevant)
            info = {**row, "relevant": relevant, "category": c["category"], "summary": c.get("summary", ""),
                    "company": c.get("company") or "", "application_id": app["id"] if app else None, "status_change": change}
            result["mails"].append(info)
            if persist:
                s.add(Mail(**info))
        if persist:
            s.commit()
    return result


def sync(days: int = 90, limit: int = 150) -> dict:
    from googleapiclient.discovery import build

    if not _sync_lock.acquire(blocking=False):
        return {"error": "Sync läuft bereits."}
    try:
        creds = _creds()
        if not creds:
            return {"error": "Nicht mit Gmail verbunden."}
        svc = build("gmail", "v1", credentials=creds, cache_discovery=False)
        # Gezielt nach Bewerbungsbezug suchen – sonst füllen Newsletter/Benachrichtigungen das Limit
        # -from:me: eigene (gesendete) Mails sind keine Antworten von Unternehmen
        q = f"newer_than:{days}d -from:me -in:sent -category:promotions -category:social -in:chats ({GMAIL_TERMS})"
        ids = []
        step = runs.step(f"Durchsuche Gmail nach Bewerbungs-Mails (letzte {days} Tage)", kind="search", agent="Gmail-Sync")
        st = step.__enter__()
        req = svc.users().messages().list(userId="me", q=q, maxResults=min(limit, 100))
        while req is not None and len(ids) < limit:
            res = req.execute()
            ids += [m["id"] for m in res.get("messages", [])]
            req = svc.users().messages().list_next(req, res)
        with Session(engine) as s:
            known = set(s.exec(select(Mail.gmail_id)).all())
        new_ids = [i for i in ids[:limit] if i not in known]
        st.done(f"{len(ids)} Treffer, {len(new_ids)} neu")
        step.__exit__(None, None, None)
        mails = []
        for mid in new_ids:
            msg = svc.users().messages().get(userId="me", id=mid, format="full").execute()
            headers = {h["name"].lower(): h["value"] for h in msg.get("payload", {}).get("headers", [])}
            mails.append({"id": mid, "from": headers.get("from", ""), "subject": headers.get("subject", ""),
                          "date": headers.get("date", ""), "snippet": msg.get("snippet", ""), "body": _body(msg.get("payload", {}))})
        with runs.step(f"Klassifiziere {len(mails)} neue Mails mit Gemini", kind="think", agent="Gmail-Sync") as cst:
            result = process(mails, progress=cst)
            cst.done(f"{result['relevant']} bewerbungsrelevant, {len(result['updates'])} Statusänderungen")
        result["fetched"] = len(ids)
        result["new"] = len(new_ids)
        _save_state(last_sync=datetime.now().isoformat(timespec="seconds"))
        if result["new"]:
            events.log("Gmail-Sync", f"{result['new']} neue Mails geprüft, {result['relevant']} bewerbungsrelevant", "/bewerbungen")
        return result
    finally:
        _sync_lock.release()


# ---------------------------------------------------------------- Import früherer Bewerbungen
def _mail_date(m: Mail) -> datetime:
    from email.utils import parsedate_to_datetime

    try:
        dt = parsedate_to_datetime(m.received_at)
    except (TypeError, ValueError):
        dt = m.created_at
    # einheitlich naiv in UTC, sonst scheitert das Sortieren an gemischten Zeitzonen-Angaben
    return dt.astimezone(timezone.utc).replace(tzinfo=None) if dt.tzinfo else dt


def _role_title(company: str, mails: list[Mail]) -> str:
    """Stellentitel aus Betreff/Zusammenfassung ableiten (ein kurzer LLM-Aufruf pro Firma)."""
    info = [{"betreff": m.subject, "zusammenfassung": m.summary} for m in mails]
    try:
        res = llm.generate(
            f"Firma: {company}\nMails: {json.dumps(info, ensure_ascii=False)}\n\n"
            'Wie heisst die Stelle, um die es geht? Nur was aus den Mails hervorgeht, sonst "Bewerbung". '
            'Antworte als JSON: {"title": "..."}',
            json_mode=True, temperature=0.0, fast=True, max_retries=3,
        )
        return (res.get("title") or "Bewerbung").strip()[:120]
    except llm.LLMError:
        return "Bewerbung"


def import_unassigned() -> dict:
    """Legt für relevante Mails ohne Bewerbung je Firma eine Bewerbung an (Status aus der neuesten Mail)."""
    created = []
    with Session(engine, expire_on_commit=False) as s:
        mails = s.exec(select(Mail).where(Mail.relevant == True, Mail.application_id == None)).all()  # noqa: E711,E712
        groups: dict[str, list[Mail]] = {}
        for m in mails:
            if m.company:
                groups.setdefault(mail_classifier.company_key(m.company), []).append(m)
        apps = _apps(s)
        for key, group in groups.items():
            group.sort(key=_mail_date)
            latest = group[-1]
            # existiert schon eine Bewerbung bei dieser Firma? -> nur verknüpfen
            existing = next((a for a in apps if mail_classifier.company_key(a["company"]) == key), None)
            if existing:
                app_id = existing["id"]
            else:
                job = Job(company=latest.company, title=_role_title(latest.company, group), portal="gmail",
                          dedup_key=f"gmail|{key}", description="Aus Gmail übernommen.",
                          posted_at=_mail_date(group[0]).date().isoformat())
                s.add(job)
                s.commit()
                status = TARGET.get(latest.category, "Abgeschickt")
                app = Application(job_id=job.id, status=status)
                s.add(app)
                s.commit()
                app_id = app.id
                created.append({"company": job.company, "title": job.title, "status": status, "mails": len(group)})
                events.log("Gmail-Sync", f"Bewerbung bei {job.company} aus Mails übernommen (Status „{status}“)", f"/bewerbungen/{app_id}")
            for m in group:
                m.application_id = app_id
                s.add(m)
            s.commit()
    return {"created": created}
