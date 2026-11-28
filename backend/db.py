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
    created_at: datetime = Field(default_factory=utcnow)


class Application(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    job_id: Optional[int] = Field(default=None, foreign_key="job.id")
    # Entdeckt, In Vorbereitung, Freigegeben, Abgeschickt, Interview, Angebot, Absage
    status: str = "Entdeckt"
    cover_letter: str = ""
    cv_json: str = "{}"
    approved: bool = False
    updated_at: datetime = Field(default_factory=utcnow)


def init_db() -> None:
    SQLModel.metadata.create_all(engine)


def get_session():
    with Session(engine) as session:
        yield session
