from fastapi import APIRouter, File, HTTPException, UploadFile
from pydantic import BaseModel

import events
import llm
import profile_store
import runs
from agents import cv_parser
from config import DATA_DIR

router = APIRouter(prefix="/api/profile", tags=["Profil"])
CV_PATH = DATA_DIR / "cv.pdf"


@router.get("")
def get_profile():
    data, goals, updated = profile_store.load()
    return {
        "cv_available": CV_PATH.exists(),
        "data": data,
        "goals": goals,
        "updated_at": updated.isoformat() if updated else None,
    }


@router.post("/cv")
async def upload_cv(file: UploadFile = File(...)):
    if not (file.filename or "").lower().endswith(".pdf"):
        raise HTTPException(400, "Bitte eine PDF-Datei hochladen.")
    CV_PATH.write_bytes(await file.read())
    return {"ok": True}


@router.post("/parse")
def parse_cv(run_id: str = ""):
    if not CV_PATH.exists():
        raise HTTPException(404, "Kein Lebenslauf unter data/cv.pdf gefunden.")
    with runs.running("cv", "Lebenslauf analysieren", run_id or None, link="/profil", agent="CV-Parser"):
        try:
            data = cv_parser.parse_cv(CV_PATH)
        except llm.LLMError as e:
            raise HTTPException(503, str(e))
        runs.finish(f"{len(data.get('experience', []))} Stationen, {len(data.get('education', []))} Ausbildungen erkannt")
    profile_store.save(data=data)
    events.log("CV-Parser", f"Lebenslauf analysiert: {len(data.get('experience', []))} Stationen, {len(data.get('education', []))} Ausbildungen", "/profil")
    return get_profile()


class ProfileUpdate(BaseModel):
    data: dict | None = None
    goals: dict | None = None


@router.put("")
def update_profile(body: ProfileUpdate):
    profile_store.save(data=body.data, goals=body.goals)
    return get_profile()
