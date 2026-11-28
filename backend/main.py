"""Bewerbungscockpit – FastAPI-Backend."""
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

import llm
from config import FRONTEND_PORT
from db import init_db
from routers import applications, autofill, dashboard, interviews, mail, profile, radar

app = FastAPI(title="Bewerbungscockpit API")
app.include_router(profile.router)
app.include_router(radar.router)
app.include_router(applications.router)
app.include_router(interviews.router)
app.include_router(autofill.router)
app.include_router(mail.router)
app.include_router(dashboard.router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[f"http://localhost:{FRONTEND_PORT}", f"http://127.0.0.1:{FRONTEND_PORT}"],
    # Chrome-Erweiterung (Schritt 5) ruft das Backend ebenfalls auf
    allow_origin_regex=r"chrome-extension://.*",
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup() -> None:
    init_db()


@app.get("/api/health")
def health():
    return {"ok": True, "llm": llm.status()}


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
