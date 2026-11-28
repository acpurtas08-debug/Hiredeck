"""Command Center: Kennzahlen, Top-Chancen, Pipeline und Agenten-Feed – alles aus echten Daten."""
import json
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter
from sqlmodel import Session, select

from db import AgentEvent, Application, InterviewSession, Job, Mail, Tracker, engine
from sources.common import norm

router = APIRouter(prefix="/api", tags=["Command Center"])

# Bekannte Firmendomains für Logos (Google-Favicon-Dienst); unbekannte Firmen bekommen Initialen
DOMAINS = {
    "alantra": "alantra.com", "deutsche bank": "db.com", "kpmg": "kpmg.com", "ey": "ey.com", "ernst young": "ey.com",
    "pricewaterhousecoopers": "pwc.com", "pwc": "pwc.com", "deloitte": "deloitte.com", "ubs": "ubs.com",
    "partners group": "partnersgroup.com", "j p morgan": "jpmorgan.com", "jpmorgan": "jpmorgan.com",
    "goldman sachs": "goldmansachs.com", "morgan stanley": "morganstanley.com", "rothschild": "rothschildandco.com",
    "lazard": "lazard.com", "citi": "citi.com", "bnp paribas": "bnpparibas.com", "societe generale": "societegenerale.com",
    "mckinsey": "mckinsey.com", "boston consulting": "bcg.com", "bcg": "bcg.com", "bain": "bain.com",
    "roland berger": "rolandberger.com", "schroders": "schroders.com", "stepstone group": "stepstonegroup.com",
    "commerzbank": "commerzbank.de", "lincoln international": "lincolninternational.com", "houlihan lokey": "hl.com",
    "mizuho": "mizuhogroup.com", "credit suisse": "credit-suisse.com", "julius baer": "juliusbaer.com",
    "zurcher kantonalbank": "zkb.ch", "grant thornton": "grantthornton.com", "rsm": "rsm.global", "enpal": "enpal.de",
    "bnp": "bnpparibas.com", "barclays": "barclays.com", "hsbc": "hsbc.com", "allianz": "allianz.com",
    "kkr": "kkr.com", "blackstone": "blackstone.com", "eqt": "eqtgroup.com", "accenture": "accenture.com",
    "oliver wyman": "oliverwyman.com", "pictet": "pictet.com", "lgt": "lgt.com", "baker mckenzie": "bakermckenzie.com",
}
ACTIVE = ("In Vorbereitung", "Freigegeben", "Abgeschickt", "Interview", "Angebot")
PIPELINE = ["Entdeckt", "In Vorbereitung", "Freigegeben", "Abgeschickt", "Interview", "Angebot"]


def _utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _local_date(dt: datetime | None) -> date | None:
    return _utc(dt).astimezone().date() if dt else None


def _spark(dates: list[date | None], days: int = 14) -> list[int]:
    """Kumulierter Bestand pro Tag der letzten `days` Tage."""
    today = date.today()
    ds = [d for d in dates if d]
    return [sum(1 for d in ds if d <= today - timedelta(days=days - 1 - i)) for i in range(days)]


def _domain(company: str) -> str | None:
    n = norm(company)
    for key, dom in DOMAINS.items():
        if n == key or n.startswith(key + " ") or f" {key} " in f" {n} " and len(key) > 3:
            return dom
    return None


@router.get("/dashboard")
def dashboard():
    now = datetime.now(timezone.utc)
    today = date.today()
    with Session(engine) as s:
        jobs = s.exec(select(Job).where(Job.tracker_id != None)).all()  # noqa: E711
        apps = s.exec(select(Application)).all()
        mails = s.exec(select(Mail).where(Mail.relevant == True)).all()  # noqa: E712
        ivs = s.exec(select(InterviewSession)).all()
        n_trackers = len(s.exec(select(Tracker)).all())
        applied = {a.job_id: a for a in apps}

        top = [j for j in jobs if (j.match_score or 0) >= 80]
        job_dates = [_local_date(j.created_at) for j in jobs]
        top_dates = [_local_date(j.created_at) for j in top]
        active = [a for a in apps if a.status in ACTIVE]
        app_dates = [_local_date(a.created_at or a.updated_at) for a in active]
        finished = sorted([i for i in ivs if i.status == "finished"], key=lambda i: _utc(i.finished_at) or now)
        last_grade = json.loads(finished[-1].report_json or "{}").get("overall_grade") if finished else None
        invites = [m for m in mails if m.category in ("Interview-Einladung", "Online-Test")]

        new_today = sum(1 for d in job_dates if d == today)
        top_week = sum(1 for d in top_dates if d and d > today - timedelta(days=7))
        top_24h = sum(1 for j in top if _utc(j.created_at) and now - _utc(j.created_at) < timedelta(hours=24))
        approved = sum(1 for a in apps if a.approved)
        waiting = sum(1 for a in apps if a.cover_letter and not a.approved and a.status in ("Entdeckt", "In Vorbereitung"))
        recent_invites = sum(1 for m in invites if _utc(m.created_at) and now - _utc(m.created_at) < timedelta(days=14))

        kpis = [
            {"key": "jobs", "label": "Stellen im Radar", "value": len(jobs), "spark": _spark(job_dates),
             "delta": f"+{new_today} heute" if new_today else f"{n_trackers} Tracker aktiv"},
            {"key": "top", "label": "Top-Treffer (Score ≥ 80)", "value": len(top), "spark": _spark(top_dates),
             "delta": f"+{top_week} diese Woche" if top_week else "keine neuen diese Woche"},
            {"key": "apps", "label": "Bewerbungen aktiv", "value": len(active), "spark": _spark(app_dates),
             "delta": f"{approved} freigegeben"},
            {"key": "interviews", "label": "Interview-Simulationen", "value": len(ivs),
             "spark": _spark([_local_date(i.created_at) for i in ivs]),
             "delta": f"Letzte Note {str(last_grade).replace('.', ',')}" if last_grade is not None else f"{len(finished)} mit Bericht"},
            {"key": "mail", "label": "Gmail-Updates", "value": len(mails), "spark": _spark([_local_date(m.created_at) for m in mails]),
             "delta": f"{len(invites)} Einladung(en) erkannt"},
        ]

        ranked = sorted(jobs, key=lambda j: (-(j.match_score or -1), -(_utc(j.created_at) or now).timestamp()))[:5]
        top_jobs = [{
            "id": j.id, "title": j.title, "company": j.company, "city": (j.location or "").split(",")[0],
            "posted_at": j.posted_at, "portal": j.portal, "score": j.match_score, "url": j.url,
            "domain": _domain(j.company),
            "application": {"id": applied[j.id].id, "status": applied[j.id].status} if j.id in applied else None,
        } for j in ranked]

        counts = {st: sum(1 for a in apps if a.status == st) for st in PIPELINE}
        counts["Entdeckt"] += sum(1 for j in jobs if j.id not in applied)  # Stellen im Radar ohne Bewerbung

    return {
        "summary": {"new_top_24h": top_24h, "new_top_week": top_week, "invites": recent_invites, "waiting_approval": waiting},
        "kpis": kpis,
        "top_jobs": top_jobs,
        "total_jobs": len(jobs),
        "pipeline": [{"label": st, "count": counts[st]} for st in PIPELINE],
    }


@router.get("/events")
def list_events(after_id: int = 0, limit: int = 20, link: str = "", steps: bool = False):
    with Session(engine) as s:
        _backfill(s)
        q = select(AgentEvent).where(AgentEvent.id > after_id)
        if link:  # z. B. Verlauf einer Bewerbung: /bewerbungen/3
            q = q.where(AgentEvent.link == link)
        if not steps:  # Einzelschritte der Läufe nur auf Wunsch (sonst flutet der Feed)
            q = q.where(AgentEvent.level != "step")
        q = q.order_by(AgentEvent.id.desc()).limit(limit)
        rows = s.exec(q).all()
    return [{"id": e.id, "agent": e.agent, "text": e.text, "link": e.link, "run_id": e.run_id, "level": e.level,
             "created_at": _utc(e.created_at).isoformat()} for e in rows]


def _backfill(s: Session) -> None:
    """Beim ersten Aufruf: Feed aus bereits vorhandenen echten Daten (mit deren Zeitstempeln) füllen."""
    if s.exec(select(AgentEvent).limit(1)).first():
        return
    evs = []
    for t in s.exec(select(Tracker)).all():
        js = s.exec(select(Job).where(Job.tracker_id == t.id)).all()
        if js:
            last = max((j.created_at for j in js if j.created_at), default=None)
            top = sum(1 for j in js if (j.match_score or 0) >= 80)
            evs.append(AgentEvent(agent="Matcher", text=f"„{t.name}“: {len(js)} Stellen bewertet, {top} davon mit Score ≥ 80", link="/stellen", created_at=last))
    for a, j in s.exec(select(Application, Job).join(Job, Job.id == Application.job_id)).all():
        if a.cover_letter:
            evs.append(AgentEvent(agent="Schreiber", text=f"Anschreiben + Lebenslauf für {j.company} erstellt", link=f"/bewerbungen/{a.id}", created_at=a.updated_at))
    for m in s.exec(select(Mail).where(Mail.relevant == True)).all():  # noqa: E712
        evs.append(AgentEvent(agent="Gmail-Sync", text=f"{m.category} von {m.company} erkannt", link="/bewerbungen", created_at=m.created_at))
    for i, j in s.exec(select(InterviewSession, Job).join(Job, Job.id == InterviewSession.job_id)).all():
        if i.status == "finished":
            grade = str(json.loads(i.report_json or "{}").get("overall_grade", "–")).replace(".", ",")
            evs.append(AgentEvent(agent="Bewerter", text=f"Interview-Bericht {j.company} fertig: Note {grade}", link=f"/interview/{i.id}/bericht", created_at=i.finished_at))
        elif i.research_json and i.research_json != "{}":
            evs.append(AgentEvent(agent="Planer", text=f"Interview mit {j.company} vorbereitet", link=f"/interview/{i.id}", created_at=i.created_at))
    for e in sorted([e for e in evs if e.created_at], key=lambda e: _utc(e.created_at)):
        s.add(e)
    s.commit()
