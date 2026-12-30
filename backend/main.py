import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Dict, List, Literal, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from database import (
    add_tutor_message,
    create_quiz,
    create_tutor_conversation,
    delete_quiz,
    delete_roadmap,
    delete_tutor_conversation,
    get_progress_analytics,
    get_quiz,
    get_roadmap,
    get_tutor_conversation,
    init_db,
    list_quizzes,
    list_roadmaps,
    list_tutor_conversations,
    log_learning_session,
    save_roadmap,
    set_roadmap_day_completion,
    submit_quiz_attempt,
)
from sarvam_service import (
    SUPPORTED_VOICE_CODES,
    SUPPORTED_VOICE_LANGUAGES,
    SarvamAPIError,
    SarvamConfigError,
    ask_tutor,
    generate_learning_roadmap,
    generate_quiz,
    synthesize_speech,
    transcribe_audio,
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

DEFAULT_ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "https://lumora-pearl-theta.vercel.app",
]

env_origins = [
    o.strip().rstrip("/")
    for o in os.getenv("CORS_ORIGINS", "").split(",")
    if o.strip()
]
allowed_origins = list(dict.fromkeys(DEFAULT_ALLOWED_ORIGINS + env_origins))

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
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


# ---------- AI Tutor Endpoints ----------

class TutorChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    conversation_id: Optional[int] = None
    skill_name: Optional[str] = Field(default=None, max_length=80)
    level: Optional[Literal["Beginner", "Intermediate", "Advanced"]] = None
    learning_goal: Optional[str] = Field(default=None, max_length=300)
    roadmap_id: Optional[int] = None
    day_number: Optional[int] = Field(default=None, ge=1, le=30)
    topic: Optional[str] = Field(default=None, max_length=200)


def _make_conversation_title(message: str) -> str:
    clean = " ".join(message.strip().split())
    return clean if len(clean) <= 52 else clean[:49].rstrip() + "..."


@app.get("/api/tutor/conversations")
def get_all_tutor_conversations():
    return {"conversations": list_tutor_conversations()}


@app.get("/api/tutor/conversations/{conversation_id}")
def get_single_tutor_conversation(conversation_id: int):
    conversation = get_tutor_conversation(conversation_id)
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return conversation


@app.post("/api/tutor/chat")
async def tutor_chat(payload: TutorChatRequest):
    question = payload.message.strip()
    if not question:
        raise HTTPException(status_code=422, detail="Message cannot be empty.")

    conversation = None
    history = []

    if payload.conversation_id is not None:
        conversation = get_tutor_conversation(payload.conversation_id)
        if not conversation:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        history = [
            {"role": m["role"], "content": m["content"]}
            for m in conversation.get("messages", [])
        ]
        skill_name = conversation["skill_name"]
        level = conversation["level"]
        learning_goal = conversation["learning_goal"]
        roadmap_id = conversation["roadmap_id"]
        day_number = conversation["day_number"]
        topic = conversation["topic"]
    else:
        skill_name = (payload.skill_name or "General Learning").strip() or "General Learning"
        level = payload.level or "Beginner"
        learning_goal = (payload.learning_goal or "Understand concepts clearly and practice effectively.").strip()
        roadmap_id = payload.roadmap_id
        day_number = payload.day_number
        topic = payload.topic.strip() if payload.topic else None

    roadmap_title = None
    if roadmap_id is not None:
        roadmap = get_roadmap(roadmap_id)
        if roadmap:
            roadmap_title = roadmap["title"]
            if payload.conversation_id is None:
                skill_name = skill_name if payload.skill_name else roadmap["skill_name"]
                level = level if payload.level else roadmap["level"]
                learning_goal = learning_goal if payload.learning_goal else roadmap["learning_goal"]
                if day_number is not None and not topic:
                    matched = next((d for d in roadmap["days"] if d["day"] == day_number), None)
                    if matched:
                        topic = matched["topic"]
        else:
            roadmap_id = None

    try:
        ai_result = await ask_tutor(
            skill_name=skill_name,
            level=level,
            learning_goal=learning_goal,
            roadmap_title=roadmap_title,
            day_number=day_number,
            topic=topic,
            history=history,
            question=question,
        )
    except SarvamConfigError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except SarvamAPIError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    if conversation is None:
        conversation = create_tutor_conversation(
            title=_make_conversation_title(question),
            skill_name=skill_name,
            level=level,
            learning_goal=learning_goal,
            roadmap_id=roadmap_id,
            day_number=day_number,
            topic=topic,
            model_used=ai_result["model_used"],
        )

    user_msg = add_tutor_message(
        conversation_id=conversation["id"],
        role="user",
        content=question,
    )
    assistant_msg = add_tutor_message(
        conversation_id=conversation["id"],
        role="assistant",
        content=ai_result["reply"],
    )
    # Track one tutor learning session per conversation per day (avoids inflating counts)
    log_learning_session(
        activity_type="tutor_chat",
        skill_name=skill_name,
        duration_minutes=5,
        reference_id=conversation["id"],
        dedupe_same_day=True,
    )

    updated = get_tutor_conversation(conversation["id"])
    return {
        "conversation": updated,
        "user_message": user_msg,
        "assistant_message": assistant_msg,
    }


@app.delete("/api/tutor/conversations/{conversation_id}")
def remove_tutor_conversation(conversation_id: int):
    deleted = delete_tutor_conversation(conversation_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return {"deleted": True, "id": conversation_id}


# ---------- Practice Arena Quiz Endpoints ----------

class QuizGenerateRequest(BaseModel):
    skill_name: str = Field(..., min_length=2, max_length=80)
    difficulty: Literal["Beginner", "Intermediate", "Advanced"]
    question_count: Literal[5, 10, 15]
    roadmap_id: Optional[int] = None
    day_number: Optional[int] = Field(default=None, ge=1, le=30)
    topic: Optional[str] = Field(default=None, max_length=200)


class QuizSubmitRequest(BaseModel):
    answers: Dict[str, int] = Field(..., description="Map of question_id (string) to selected option index (0-3)")


@app.get("/api/quizzes")
def get_all_quizzes():
    return {"quizzes": list_quizzes()}


@app.get("/api/quizzes/{quiz_id}")
def get_single_quiz(quiz_id: int):
    quiz = get_quiz(quiz_id, include_answers=False)
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found.")
    return quiz


@app.post("/api/quizzes/generate")
async def create_new_quiz(payload: QuizGenerateRequest):
    skill_name = payload.skill_name.strip()
    if len(skill_name) < 2:
        raise HTTPException(status_code=422, detail="Skill name must be at least 2 characters.")

    topic = payload.topic.strip() if payload.topic else None
    learning_objectives: List[str] = []
    roadmap_id = payload.roadmap_id
    day_number = payload.day_number

    if roadmap_id is not None:
        roadmap = get_roadmap(roadmap_id)
        if roadmap:
            if day_number is not None:
                matched_day = next((d for d in roadmap["days"] if d["day"] == day_number), None)
                if matched_day:
                    topic = topic or matched_day["topic"]
                    learning_objectives = matched_day.get("objectives", [])
            elif not topic:
                topic = roadmap["title"]
                # Pull a compact sample of objectives from the roadmap
                for d in roadmap["days"][:3]:
                    learning_objectives.extend(d.get("objectives", [])[:2])
        else:
            roadmap_id = None

    try:
        generated = await generate_quiz(
            skill_name=skill_name,
            difficulty=payload.difficulty,
            question_count=payload.question_count,
            topic=topic,
            learning_objectives=learning_objectives,
        )
    except SarvamConfigError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except SarvamAPIError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    saved = create_quiz(
        title=generated["title"],
        skill_name=skill_name,
        topic=topic or skill_name,
        difficulty=payload.difficulty,
        roadmap_id=roadmap_id,
        day_number=day_number,
        questions=generated["questions"],
        model_used=generated["model_used"],
    )
    return saved


@app.post("/api/quizzes/{quiz_id}/submit")
def submit_quiz(quiz_id: int, payload: QuizSubmitRequest):
    quiz = get_quiz(quiz_id, include_answers=True)
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found.")
    if quiz["status"] == "completed":
        raise HTTPException(status_code=409, detail="This quiz has already been submitted.")

    questions = quiz["questions"]
    valid_qids = {str(q["id"]) for q in questions}
    for qid, selected in payload.answers.items():
        if qid not in valid_qids:
            raise HTTPException(
                status_code=422, detail=f"Unknown question id '{qid}' in submission."
            )
        if selected not in (0, 1, 2, 3):
            raise HTTPException(
                status_code=422,
                detail=f"Invalid option index '{selected}' for question '{qid}'. Must be 0–3.",
            )

    normalized_answers: Dict[str, int] = {}
    correct_count = 0
    incorrect_count = 0
    weak_topic_counts: Dict[str, int] = {}

    for q in questions:
        qid = str(q["id"])
        selected = payload.answers.get(qid)
        if selected is not None:
            normalized_answers[qid] = selected
            if selected == q["correct_index"]:
                correct_count += 1
            else:
                incorrect_count += 1
                sub = q.get("subtopic") or quiz["topic"] or quiz["skill_name"]
                weak_topic_counts[sub] = weak_topic_counts.get(sub, 0) + 1
        else:
            incorrect_count += 1
            sub = q.get("subtopic") or quiz["topic"] or quiz["skill_name"]
            weak_topic_counts[sub] = weak_topic_counts.get(sub, 0) + 1

    total = len(questions)
    score_percent = round((correct_count / total) * 100, 1) if total > 0 else 0.0

    weak_topics = [
        topic for topic, _ in sorted(weak_topic_counts.items(), key=lambda item: -item[1])
    ]

    recommendations: List[str] = []
    if score_percent >= 90:
        recommendations.append(
            f"Strong mastery of {quiz['topic'] or quiz['skill_name']}! Consider moving up to the next difficulty level."
        )
    elif weak_topics:
        for wt in weak_topics[:3]:
            recommendations.append(
                f"Revise '{wt}' — ask the AI Tutor for a step-by-step walkthrough and practice example."
            )
    if score_percent < 70:
        recommendations.append(
            "Revisit the day's learning objectives and practical tasks in your AI Roadmap before retaking."
        )
    elif score_percent < 90:
        recommendations.append(
            "Review the explanations for the questions you missed and try another quick 5-question quiz."
        )

    updated = submit_quiz_attempt(
        quiz_id=quiz_id,
        user_answers=normalized_answers,
        score_percent=score_percent,
        correct_count=correct_count,
        incorrect_count=incorrect_count,
        weak_topics=weak_topics,
        recommendations=recommendations,
    )
    if not updated:
        raise HTTPException(status_code=409, detail="This quiz has already been submitted.")
    log_learning_session(
        activity_type="quiz",
        skill_name=quiz["skill_name"],
        duration_minutes=max(2, len(questions)),
        reference_id=quiz_id,
        dedupe_same_day=True,
    )
    return updated


@app.delete("/api/quizzes/{quiz_id}")
def remove_quiz(quiz_id: int):
    deleted = delete_quiz(quiz_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Quiz not found.")
    return {"deleted": True, "id": quiz_id}


# ---------- Voice-Based Learning (Saaras STT & Bulbul TTS) ----------

MAX_AUDIO_BYTES = 10 * 1024 * 1024  # 10 MB limit for short voice questions
ALLOWED_AUDIO_EXTENSIONS = {
    ".wav", ".mp3", ".ogg", ".opus", ".webm", ".m4a", ".aac", ".flac", ".mp4"
}
ALLOWED_AUDIO_MIME_PREFIXES = ("audio/", "video/webm", "application/ogg")


class TTSRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=6000)
    language_code: str = Field(default="en-IN", max_length=16)


@app.get("/api/voice/languages")
def get_voice_languages():
    return {
        "languages": SUPPORTED_VOICE_LANGUAGES,
        "stt_model": os.getenv("SARVAM_STT_MODEL", "saaras:v4"),
        "tts_model": os.getenv("SARVAM_TTS_MODEL", "bulbul:v3"),
    }


@app.post("/api/voice/transcribe")
async def voice_transcribe(
    file: UploadFile = File(...),
    language_code: Optional[str] = Form(default="en-IN"),
):
    filename = file.filename or "recording.webm"
    ext = Path(filename).suffix.lower()
    content_type = (file.content_type or "application/octet-stream").lower().split(";")[0].strip()

    if ext not in ALLOWED_AUDIO_EXTENSIONS and not content_type.startswith(ALLOWED_AUDIO_MIME_PREFIXES):
        raise HTTPException(
            status_code=415,
            detail="Unsupported audio format. Please upload WAV, MP3, WebM, OGG, M4A, AAC, or FLAC.",
        )

    lang = (language_code or "en-IN").strip()
    if lang != "auto" and lang not in SUPPORTED_VOICE_CODES:
        raise HTTPException(
            status_code=422,
            detail=f"Unsupported language code '{lang}'.",
        )

    # Read strictly in memory without persisting audio files to disk
    audio_bytes = await file.read(MAX_AUDIO_BYTES + 1)
    if len(audio_bytes) > MAX_AUDIO_BYTES:
        raise HTTPException(
            status_code=413,
            detail="Audio file is too large. Please keep recordings under 10 MB (30 seconds max for REST transcription).",
        )
    if len(audio_bytes) == 0:
        raise HTTPException(status_code=422, detail="Audio recording is empty.")

    try:
        result = await transcribe_audio(
            audio_bytes=audio_bytes,
            filename=filename,
            content_type=content_type if content_type.startswith("audio/") else "audio/webm",
            language_code=lang,
        )
    except SarvamConfigError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except SarvamAPIError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    return result


@app.post("/api/voice/tts")
async def voice_tts(payload: TTSRequest):
    text = payload.text.strip()
    if not text:
        raise HTTPException(status_code=422, detail="Text cannot be empty.")

    lang = payload.language_code.strip()
    if lang not in SUPPORTED_VOICE_CODES:
        raise HTTPException(
            status_code=422,
            detail=f"Unsupported language code '{lang}' for Bulbul TTS.",
        )

    try:
        result = await synthesize_speech(text=text, language_code=lang)
    except SarvamConfigError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except SarvamAPIError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    return result


# ---------- Learning Progress & Analytics Endpoints ----------

class RoadmapDayCompletionRequest(BaseModel):
    completed: bool = True
    study_minutes: Optional[int] = Field(default=None, ge=1, le=480)


class StudySessionRequest(BaseModel):
    skill_name: str = Field(..., min_length=2, max_length=80)
    duration_minutes: int = Field(..., ge=1, le=480)
    activity_date: Optional[str] = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")


@app.post("/api/roadmaps/{roadmap_id}/days/{day_number}/complete")
def toggle_roadmap_day(
    roadmap_id: int,
    day_number: int,
    payload: RoadmapDayCompletionRequest,
):
    updated = set_roadmap_day_completion(
        roadmap_id=roadmap_id,
        day_number=day_number,
        completed=payload.completed,
        study_minutes=payload.study_minutes,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Roadmap or day not found.")
    return updated


@app.post("/api/progress/sessions")
def create_study_session(payload: StudySessionRequest):
    session = log_learning_session(
        activity_type="manual_study",
        skill_name=payload.skill_name.strip(),
        duration_minutes=payload.duration_minutes,
        activity_date=payload.activity_date,
        dedupe_same_day=False,
    )
    return session


@app.get("/api/progress/overview")
def progress_overview():
    return get_progress_analytics()


@app.get("/api/progress/activity")
def progress_activity():
    data = get_progress_analytics()
    return {
        "daily_activity": data["daily_activity"],
        "weekly_study_time": data["weekly_study_time"],
        "recent_sessions": data["recent_sessions"],
    }


@app.get("/api/progress/quizzes")
def progress_quizzes():
    data = get_progress_analytics()
    return {
        "quiz_history": data["quiz_history"],
        "topic_performance": data["topic_performance"],
        "average_quiz_score": data["overall"]["average_quiz_score"],
        "quizzes_attempted": data["overall"]["quizzes_attempted"],
    }


@app.get("/api/progress/roadmaps")
def progress_roadmaps():
    data = get_progress_analytics()
    return {
        "roadmap_completion": data["roadmap_completion"],
        "completed_days": data["overall"]["completed_days"],
        "total_roadmap_days": data["overall"]["total_roadmap_days"],
        "total_progress_percent": data["overall"]["total_progress_percent"],
    }


@app.get("/api/progress/streak")
def progress_streak():
    data = get_progress_analytics()
    return {
        "current_streak": data["overall"]["current_streak"],
        "longest_streak": data["overall"]["longest_streak"],
    }


@app.get("/api/progress/recommendations")
def progress_recommendations():
    data = get_progress_analytics()
    return {"recommendations": data["recommendations"]}
