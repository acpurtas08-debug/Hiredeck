"""Zentrale Konfiguration. Liest .env aus dem Repo-Root."""
from pathlib import Path
import os

from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
DATA_DIR.mkdir(exist_ok=True)

load_dotenv(ROOT_DIR / ".env")

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "").strip()
# Free Tier: konservativ drosseln (Requests pro Minute)
GEMINI_RPM = int(os.getenv("GEMINI_RPM", "8"))

BACKEND_PORT = int(os.getenv("BACKEND_PORT", "8000"))
FRONTEND_PORT = int(os.getenv("FRONTEND_PORT", "3000"))

DB_PATH = DATA_DIR / "app.db"
LLM_CACHE_DIR = DATA_DIR / "llm_cache"
