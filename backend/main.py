"""Bewerbungscockpit – FastAPI-Backend."""
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

import llm
import settings_store
from config import FRONTEND_PORT
from db import init_db, utcnow
from routers import applications, autofill, dashboard, interviews, mail, profile, radar
from routers import prep as prep_router
from routers import runs as runs_router

app = FastAPI(title="Bewerbungscockpit API")
app.include_router(profile.router)
app.include_router(radar.router)
app.include_router(applications.router)
app.include_router(interviews.router)
app.include_router(autofill.router)
app.include_router(mail.router)
app.include_router(dashboard.router)
app.include_router(runs_router.router)
app.include_router(prep_router.router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[f"http://localhost:{FRONTEND_PORT}", f"http://127.0.0.1:{FRONTEND_PORT}"],
    # Chrome-Erweiterung (Schritt 5) ruft das Backend ebenfalls auf
    allow_origin_regex=r"chrome-extension://.*",
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def track_extension(request: Request, call_next):
    # Anfragen der Chrome-Erweiterung erkennen -> "Erweiterung verbunden" in der Sidebar
    if request.headers.get("origin", "").startswith("chrome-extension://"):
        settings_store.update(extension_last_seen=utcnow().isoformat())
    return await call_next(request)


@app.on_event("startup")
def on_startup() -> None:
    init_db()


@app.get("/api/health")
def health():
    s = settings_store.load()
    return {"ok": True, "llm": llm.status(), "extension_last_seen": s.get("extension_last_seen"), "demo_mode": bool(s.get("demo_mode"))}


class SettingsIn(BaseModel):
    demo_mode: bool


@app.get("/api/settings")
def get_settings():
    return {"demo_mode": settings_store.demo_mode(), "demo_personal": settings_store.DEMO_PERSONAL}


@app.put("/api/settings")
def put_settings(body: SettingsIn):
    settings_store.update(demo_mode=body.demo_mode)
    return get_settings()


@app.post("/api/llm/test")
def llm_test():
    """Kurzer Rundlauf-Test gegen Gemini (JSON-Mode, ohne Cache)."""
    try:
        result = llm.generate(
            'Antworte als JSON: {"status": "ok", "nachricht": "<ein kurzer Satz auf Deutsch>"}',
            json_mode=True,
            use_cache=False,
            max_retries=2,
        )
    except llm.LLMError as e:
        raise HTTPException(status_code=503, detail=str(e))
    return {"ok": True, "model": llm.status()["model"], "result": result}
