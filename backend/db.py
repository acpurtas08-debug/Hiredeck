"""SQLite-Datenbank (data/app.db) und Datenmodelle."""
from datetime import datetime, timezone
from typing import Optional

from sqlmodel import Field, Session, SQLModel, create_engine

from config import DB_PATH

def utcnow() -> datetime:
    return datetime.now(timezone.utc)


engine = create_engine(f"sqlite:///{DB_PATH}", connect_args={"check_same_thread": False})


class Profile(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    data_json: str = "{}"  # strukturiertes Profil aus dem CV
    goals_json: str = "{}"  # Zielrollen, Branchen, Regionen, Zeitraum
    updated_at: datetime = Field(default_factory=utcnow)


class Tracker(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    name: str
    keywords: str = ""
    field: str = ""
    company_size: str = ""
    location: str = ""
    contract_type: str = ""  # Praktikum / Werkstudent / Vollzeit
    portals: str = ""  # kommagetrennt
    created_at: datetime = Field(default_factory=utcnow)


class Job(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    tracker_id: Optional[int] = Field(default=None, foreign_key="tracker.id")
    company: str
    title: str
    location: str = ""
    portal: str = ""
    url: str = ""
    description: str = ""
    posted_at: Optional[str] = None
    dedup_key: str = Field(index=True)
    match_score: Optional[int] = None
    match_reason: str = ""
    match_parts_json: str = "{}"  # Teil-Scores: skills, branche, standort, timing, senioritaet
    keywords_json: str = ""  # Schlüsselwörter der Anzeige (für Markierung in Anschreiben/CV)
    created_at: datetime = Field(default_factory=utcnow)


class Application(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    job_id: Optional[int] = Field(default=None, foreign_key="job.id")
    # Entdeckt, In Vorbereitung, Freigegeben, Abgeschickt, Interview, Angebot, Absage
    status: str = "Entdeckt"
    cover_letter: str = ""  # JSON: {subject, salutation, paragraphs[], closing}
    cv_json: str = "{}"
    language: str = ""
    changes_json: str = "[]"  # was der Agent angepasst hat
    fact_check_json: str = "{}"
    files_json: str = "{}"  # erzeugte Dateien nach Freigabe
    autofill_json: str = "[]"  # Rückmeldungen der Chrome-Erweiterung (wann, wo, wie viele Felder)
    approved: bool = False
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class InterviewSession(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    job_id: Optional[int] = Field(default=None, foreign_key="job.id")
    language: str = "de"
    demo: bool = True
    panel: bool = False
    # preparing -> ready -> running -> finished (oder error)
    status: str = "preparing"
    prep_step: str = ""
    run_id: str = ""  # Live-Schritte der Vorbereitung
    report_run_id: str = ""
    error: str = ""
    research_json: str = "{}"
    plan_json: str = "{}"
    transcript_json: str = "[]"
    evals_json: str = "[]"
    report_json: str = "{}"
    current_phase: int = 0
    phase_started_s: float = 0  # Gesamtzeit (s), zu der die aktuelle Phase begann
    created_at: datetime = Field(default_factory=utcnow)
    finished_at: Optional[datetime] = None


class InterviewPrepDoc(SQLModel, table=True):
    """Interview-Vorbereitung pro Stelle (Briefing, Fragen, Story-Bank, Lernkarten …)."""
    __tablename__ = "interview_prep"
    id: Optional[int] = Field(default=None, primary_key=True)
    job_id: int = Field(foreign_key="job.id", index=True)
    status: str = "preparing"  # preparing -> ready | error
    run_id: str = ""
    error: str = ""
    data_json: str = "{}"
    progress_json: str = "{}"  # abgehakte Fragen/Karten/Checkliste
    interview_date: str = ""  # JJJJ-MM-TT (manuell oder aus Gmail)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class Mail(SQLModel, table=True):
    """Klassifizierte Mails – nur lokal gespeichert."""
    id: Optional[int] = Field(default=None, primary_key=True)
    gmail_id: str = Field(index=True, unique=True)
    sender: str = ""
    subject: str = ""
    received_at: str = ""
    snippet: str = ""
    relevant: bool = False
    category: str = ""
    summary: str = ""
    company: str = ""
    application_id: Optional[int] = Field(default=None, foreign_key="application.id")
    status_change: str = ""  # z. B. "Abgeschickt → Interview"
    created_at: datetime = Field(default_factory=utcnow)


class AgentEvent(SQLModel, table=True):
    """Aktivitäts-Feed: jeder Agent schreibt hier kurz, was er getan hat (Command Center)."""
    __tablename__ = "agent_events"
    id: Optional[int] = Field(default=None, primary_key=True)
    created_at: datetime = Field(default_factory=utcnow, index=True)
    agent: str  # Radar, Matcher, Schreiber, Faktencheck, Gmail-Sync, Recherche, Planer, Interviewer, Bewerter, CV-Parser
    text: str
    link: str = ""  # Route im Frontend, z. B. /bewerbungen/3
    run_id: str = ""  # zugehöriger Agent-Lauf (runs.py)
    level: str = "info"  # info = Zusammenfassung, step = einzelner Arbeitsschritt, error


STATUSES = ["Entdeckt", "In Vorbereitung", "Freigegeben", "Abgeschickt", "Interview", "Angebot", "Absage"]


def _add_missing_columns() -> None:
    """Mini-Migration: neue Modellfelder als Spalten an bestehende Tabellen anhängen."""
    from sqlalchemy import inspect, text

    insp = inspect(engine)
    with engine.begin() as conn:
        for table in SQLModel.metadata.sorted_tables:
            if not insp.has_table(table.name):
                continue
            existing = {c["name"] for c in insp.get_columns(table.name)}
            for col in table.columns:
                if col.name not in existing:
                    coltype = col.type.compile(engine.dialect)
                    conn.execute(text(f'ALTER TABLE "{table.name}" ADD COLUMN "{col.name}" {coltype}'))


def init_db() -> None:
    SQLModel.metadata.create_all(engine)
    _add_missing_columns()


def get_session():
    with Session(engine) as session:
        yield session
