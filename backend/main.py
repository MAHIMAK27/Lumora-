import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from database import delete_roadmap, get_roadmap, init_db, list_roadmaps, save_roadmap
from sarvam_service import (
    SarvamAPIError,
    SarvamConfigError,
    generate_learning_roadmap,
)

# Load .env from backend/ first, then fall back to project root .env
ROOT_DIR = Path(__file__).resolve().parent.parent
load_dotenv(Path(__file__).resolve().parent / ".env")
load_dotenv(ROOT_DIR / ".env")


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(title="Lumora API", version="0.2.0", lifespan=lifespan)

origins = os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in origins],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class RoadmapRequest(BaseModel):
    skill_name: str = Field(..., min_length=2, max_length=80)
    level: Literal["Beginner", "Intermediate", "Advanced"]
    learning_goal: str = Field(..., min_length=5, max_length=300)
    daily_study_minutes: int = Field(..., ge=15, le=240)
    duration_days: Literal[7, 14, 30]


@app.get("/api/health")
def health_check():
    api_key = os.getenv("SARVAM_API_KEY", "").strip()
    configured = bool(api_key and api_key != "your_sarvam_api_key_here")
    return {
        "status": "ok",
        "service": "lumora-backend",
        "sarvam_configured": configured,
        "sarvam_model": os.getenv("SARVAM_MODEL", "sarvam-105b"),
    }


@app.get("/api/roadmaps")
def get_all_roadmaps():
    return {"roadmaps": list_roadmaps()}


@app.get("/api/roadmaps/{roadmap_id}")
def get_single_roadmap(roadmap_id: int):
    roadmap = get_roadmap(roadmap_id)
    if not roadmap:
        raise HTTPException(status_code=404, detail="Roadmap not found.")
    return roadmap


@app.post("/api/roadmaps/generate")
async def create_roadmap(payload: RoadmapRequest):
    try:
        generated = await generate_learning_roadmap(
            skill_name=payload.skill_name.strip(),
            level=payload.level,
            learning_goal=payload.learning_goal.strip(),
            daily_study_minutes=payload.daily_study_minutes,
            duration_days=payload.duration_days,
        )
    except SarvamConfigError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except SarvamAPIError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    saved = save_roadmap(
        skill_name=payload.skill_name.strip(),
        level=payload.level,
        learning_goal=payload.learning_goal.strip(),
        daily_study_minutes=payload.daily_study_minutes,
        duration_days=payload.duration_days,
        title=generated["title"],
        summary=generated["summary"],
        days=generated["days"],
        model_used=generated["model_used"],
    )
    return saved


@app.delete("/api/roadmaps/{roadmap_id}")
def remove_roadmap(roadmap_id: int):
    deleted = delete_roadmap(roadmap_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Roadmap not found.")
    return {"deleted": True, "id": roadmap_id}
