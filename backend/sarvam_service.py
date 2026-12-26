import json
import os
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import httpx
from dotenv import load_dotenv

ENV_PATH = Path(__file__).resolve().parent / ".env"
load_dotenv(dotenv_path=ENV_PATH)

SARVAM_API_URL = "https://api.sarvam.ai/v2/chat/completions"
SARVAM_STT_URL = "https://api.sarvam.ai/speech-to-text"
SARVAM_TTS_URL = "https://api.sarvam.ai/text-to-speech"

# Shared languages supported by both Saaras (STT) and Bulbul (TTS)
SUPPORTED_VOICE_LANGUAGES: List[Dict[str, str]] = [
    {"code": "en-IN", "label": "English (India)"},
    {"code": "hi-IN", "label": "Hindi"},
    {"code": "bn-IN", "label": "Bengali"},
    {"code": "gu-IN", "label": "Gujarati"},
    {"code": "kn-IN", "label": "Kannada"},
    {"code": "ml-IN", "label": "Malayalam"},
    {"code": "mr-IN", "label": "Marathi"},
    {"code": "od-IN", "label": "Odia"},
    {"code": "pa-IN", "label": "Punjabi"},
    {"code": "ta-IN", "label": "Tamil"},
    {"code": "te-IN", "label": "Telugu"},
]
SUPPORTED_VOICE_CODES = {item["code"] for item in SUPPORTED_VOICE_LANGUAGES}


class SarvamConfigError(RuntimeError):
    """Raised when Sarvam API credentials are missing or invalid."""


class SarvamAPIError(RuntimeError):
    """Raised when the Sarvam API call fails or returns invalid data."""


def _extract_json_object(text: str) -> Dict[str, Any]:
    """Extract a JSON object from model output, handling optional markdown fences."""
    cleaned = text.strip()
    fence_match = re.search(r"```(?:json)?\s*(\{.*\})\s*```", cleaned, re.DOTALL)
    if fence_match:
        cleaned = fence_match.group(1)
    else:
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start != -1 and end != -1 and end > start:
            cleaned = cleaned[start : end + 1]
    return json.loads(cleaned)


def _get_sarvam_config() -> Tuple[str, str]:
    api_key = os.getenv("SARVAM_API_KEY")
    if not api_key or not api_key.strip() or api_key.strip() == "your_sarvam_api_key_here":
        raise SarvamConfigError(
            "SARVAM_API_KEY is not configured. Add your real Sarvam API key to backend/.env and restart the server."
        )
    model = (os.getenv("SARVAM_MODEL") or "sarvam-105b").strip() or "sarvam-105b"
    return api_key.strip(), model


async def _call_sarvam_chat(
    *,
    messages: List[Dict[str, str]],
    temperature: float = 0.5,
    max_tokens: int = 2048,
    timeout: float = 90.0,
    response_format: Optional[Dict[str, str]] = None,
) -> Tuple[str, str]:
    """Shared Sarvam V2 chat completions caller. Returns (content, model_used)."""
    api_key, model = _get_sarvam_config()

    payload: Dict[str, Any] = {
        "model": model,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    if response_format is not None:
        payload["response_format"] = response_format

    headers = {
        "api-subscription-key": api_key,
        "Content-Type": "application/json",
    }

    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.post(SARVAM_API_URL, headers=headers, json=payload)
    except httpx.RequestError as exc:
        raise SarvamAPIError(f"Could not reach Sarvam API: {exc}") from exc

    if response.status_code != 200:
        detail = response.text[:400]
        raise SarvamAPIError(
            f"Sarvam API returned HTTP {response.status_code}: {detail}"
        )

    try:
        data = response.json()
        content = data["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError) as exc:
        raise SarvamAPIError(
            "Sarvam API returned an unexpected response format. Please try again."
        ) from exc

    if not isinstance(content, str) or not content.strip():
        raise SarvamAPIError("Sarvam API returned an empty response. Please try again.")

    return content.strip(), model


async def generate_learning_roadmap(
    *,
    skill_name: str,
    level: str,
    learning_goal: str,
    daily_study_minutes: int,
    duration_days: int,
) -> Dict[str, Any]:
    system_prompt = (
        "You are Lumora's expert curriculum designer. "
        "Generate a practical, structured learning roadmap as strictly valid JSON only (no markdown, no extra prose). "
        "Use this exact JSON schema:\n"
        "{\n"
        '  "title": "Concise roadmap title",\n'
        '  "summary": "2-sentence overview tailored to the learner goal",\n'
        '  "days": [\n'
        "    {\n"
        '      "day": 1,\n'
        '      "topic": "Specific daily topic",\n'
        '      "objectives": ["Objective 1", "Objective 2"],\n'
        '      "practice_tasks": ["Concrete hands-on exercise 1", "Exercise 2"],\n'
        f'      "estimated_minutes": {daily_study_minutes}\n'
        "    }\n"
        "  ]\n"
        "}\n"
        f"Produce exactly {duration_days} day entries numbered 1 through {duration_days}."
    )

    user_prompt = (
        f"Skill: {skill_name}\n"
        f"Current level: {level}\n"
        f"Learning goal: {learning_goal}\n"
        f"Available study time per day: {daily_study_minutes} minutes\n"
        f"Preferred duration: {duration_days} days\n\n"
        "Create the complete personalized daily roadmap now."
    )

    content, model = await _call_sarvam_chat(
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        temperature=0.4,
        max_tokens=4096 if duration_days <= 14 else 8192,
        timeout=90.0,
    )

    try:
        parsed = _extract_json_object(content)
    except json.JSONDecodeError as exc:
        raise SarvamAPIError(
            "Sarvam API responded, but the roadmap could not be parsed as valid JSON. Please try again."
        ) from exc

    days = parsed.get("days")
    if not isinstance(days, list) or len(days) == 0:
        raise SarvamAPIError(
            "Sarvam API returned an incomplete roadmap without daily lessons."
        )

    normalized_days = []
    for idx, item in enumerate(days, start=1):
        normalized_days.append(
            {
                "day": int(item.get("day", idx)),
                "topic": str(item.get("topic", f"Day {idx} Topic")),
                "objectives": [str(o) for o in item.get("objectives", []) if str(o).strip()],
                "practice_tasks": [
                    str(t) for t in item.get("practice_tasks", []) if str(t).strip()
                ],
                "estimated_minutes": int(item.get("estimated_minutes", daily_study_minutes)),
            }
        )

    return {
        "title": str(parsed.get("title", f"{skill_name} — {duration_days}-Day Roadmap")),
        "summary": str(
            parsed.get(
                "summary",
                f"A personalized {duration_days}-day {level.lower()} plan for {skill_name}.",
            )
        ),
        "days": normalized_days,
        "model_used": model,
    }


async def ask_tutor(
    *,
    skill_name: str,
    level: str,
    learning_goal: str,
    roadmap_title: Optional[str] = None,
    day_number: Optional[int] = None,
    topic: Optional[str] = None,
    history: Optional[List[Dict[str, str]]] = None,
    question: str,
) -> Dict[str, str]:
    context_lines = [
        f"- Skill: {skill_name}",
        f"- Proficiency level: {level}",
        f"- Learning goal: {learning_goal or 'Build strong practical understanding'}",
    ]
    if roadmap_title:
        context_lines.append(f"- Active roadmap: {roadmap_title}")
    if day_number is not None and topic:
        context_lines.append(f"- Current focus: Day {day_number} — {topic}")
    elif topic:
        context_lines.append(f"- Current topic: {topic}")

    system_prompt = (
        "You are Lumora's friendly, practical AI Tutor.\n"
        "Learner context:\n"
        + "\n".join(context_lines)
        + "\n\nGuidelines:\n"
        "- Explain concepts in clear, simple, human-like language.\n"
        f"- Tailor depth and vocabulary to a {level} learner.\n"
        "- Break complex ideas into short, digestible steps.\n"
        "- Include practical real-world examples, and include clean fenced code blocks (```language ... ```) when relevant.\n"
        "- Use prior messages in this conversation to answer follow-up questions accurately.\n"
        "- Stay concise and helpful — avoid robotic or unnecessarily long walls of text."
    )

    messages: List[Dict[str, str]] = [{"role": "system", "content": system_prompt}]

    # Keep the last 16 messages for context window efficiency
    for msg in (history or [])[-16:]:
        role = msg.get("role")
        content = msg.get("content", "")
        if role in ("user", "assistant") and content:
            messages.append({"role": role, "content": content})

    messages.append({"role": "user", "content": question})

    reply, model = await _call_sarvam_chat(
        messages=messages,
        temperature=0.6,
        max_tokens=1500,
        timeout=60.0,
    )
    return {"reply": reply, "model_used": model}


async def generate_quiz(
    *,
    skill_name: str,
    difficulty: str,
    question_count: int,
    topic: Optional[str] = None,
    learning_objectives: Optional[List[str]] = None,
) -> Dict[str, Any]:
    focus_topic = topic.strip() if topic and topic.strip() else skill_name
    objectives_text = ""
    if learning_objectives:
        cleaned_objs = [str(o).strip() for o in learning_objectives if str(o).strip()]
        if cleaned_objs:
            objectives_text = "Learning objectives:\n" + "\n".join(
                f"- {o}" for o in cleaned_objs
            )

    system_prompt = (
        "You are Lumora's expert assessment designer. "
        "Generate a high-quality multiple-choice quiz as strictly valid JSON only (no markdown fences, no extra commentary). "
        "Use this exact JSON schema:\n"
        "{\n"
        '  "title": "Concise quiz title",\n'
        '  "questions": [\n'
        "    {\n"
        '      "id": 1,\n'
        '      "question": "Clear question text",\n'
        '      "options": ["Option A", "Option B", "Option C", "Option D"],\n'
        '      "correct_index": 0,\n'
        '      "explanation": "Short, clear explanation of why the correct option is right",\n'
        f'      "difficulty": "{difficulty}",\n'
        '      "subtopic": "Specific subtopic tested by this question"\n'
        "    }\n"
        "  ]\n"
        "}\n"
        f"Rules:\n"
        f"- Produce exactly {question_count} unique questions numbered 1 through {question_count}.\n"
        "- Every question must have exactly 4 distinct options.\n"
        "- `correct_index` must be an integer 0, 1, 2, or 3 matching the correct option.\n"
        "- Keep explanations concise (1-2 sentences) and educational."
    )

    user_prompt = (
        f"Skill: {skill_name}\n"
        f"Topic: {focus_topic}\n"
        f"Difficulty: {difficulty}\n"
        f"Number of questions: {question_count}\n"
        f"{objectives_text}\n\n"
        "Generate the quiz JSON now."
    )

    max_tokens = 3000 if question_count <= 5 else 5000 if question_count <= 10 else 7500
    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]

    parsed = None
    model = "sarvam-105b"
    last_error: Optional[Exception] = None
    for attempt in range(2):
        content, model = await _call_sarvam_chat(
            messages=messages,
            temperature=0.2 if attempt == 0 else 0.1,
            max_tokens=max_tokens,
            timeout=90.0,
            response_format={"type": "json_object"},
        )
        try:
            parsed = _extract_json_object(content)
            break
        except json.JSONDecodeError as exc:
            last_error = exc
            # Ask Sarvam to strictly reformat without altering quiz content
            if attempt == 0:
                messages = [
                    {
                        "role": "system",
                        "content": "Return strictly valid RFC 8259 JSON only with properly escaped quotes and no markdown.",
                    },
                    {"role": "user", "content": f"{user_prompt}\n\nPrevious output had invalid JSON syntax. Return only valid JSON."},
                ]

    if parsed is None:
        raise SarvamAPIError(
            "Sarvam API responded, but the quiz could not be parsed as valid JSON. Please try again."
        ) from last_error

    raw_questions = parsed.get("questions")
    if not isinstance(raw_questions, list) or len(raw_questions) == 0:
        raise SarvamAPIError(
            "Sarvam API returned an incomplete quiz without questions."
        )

    normalized_questions: List[Dict[str, Any]] = []
    for idx, item in enumerate(raw_questions[:question_count], start=1):
        if not isinstance(item, dict):
            continue
        options = [str(o).strip() for o in item.get("options", []) if str(o).strip()]
        if len(options) != 4:
            continue
        correct_idx = item.get("correct_index")
        if not isinstance(correct_idx, int) or correct_idx not in (0, 1, 2, 3):
            continue
        q_text = str(item.get("question", "")).strip()
        if not q_text:
            continue
        normalized_questions.append(
            {
                "id": idx,
                "question": q_text,
                "options": options,
                "correct_index": correct_idx,
                "correct_answer": options[correct_idx],
                "explanation": str(item.get("explanation", "")).strip()
                or "Review this concept carefully in your roadmap or AI Tutor.",
                "difficulty": str(item.get("difficulty", difficulty)).strip() or difficulty,
                "subtopic": str(item.get("subtopic", focus_topic)).strip() or focus_topic,
            }
        )

    if len(normalized_questions) < min(3, question_count):
        raise SarvamAPIError(
            "Sarvam API did not return enough valid multiple-choice questions. Please try again."
        )

    return {
        "title": str(parsed.get("title", f"{focus_topic} — {difficulty} Quiz")).strip(),
        "questions": normalized_questions,
        "model_used": model,
    }


def _clean_text_for_speech(text: str, max_chars: int = 2400) -> Tuple[str, bool]:
    """Strip markdown formatting and code blocks so Bulbul speaks naturally."""
    cleaned = re.sub(r"```[\s\S]*?```", " (code example shown on screen) ", text)
    cleaned = re.sub(r"`([^`]+)`", r"\1", cleaned)
    cleaned = re.sub(r"\*\*([^*]+)\*\*", r"\1", cleaned)
    cleaned = re.sub(r"\*([^*]+)\*", r"\1", cleaned)
    cleaned = re.sub(r"^#{1,6}\s*", "", cleaned, flags=re.MULTILINE)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    truncated = False
    if len(cleaned) > max_chars:
        cleaned = cleaned[:max_chars].rsplit(" ", 1)[0].rstrip() + "..."
        truncated = True
    return cleaned, truncated


async def transcribe_audio(
    *,
    audio_bytes: bytes,
    filename: str,
    content_type: str,
    language_code: Optional[str] = None,
) -> Dict[str, Any]:
    """Transcribe short audio (<=30s REST limit) using Sarvam Saaras in memory."""
    api_key, _ = _get_sarvam_config()
    stt_model = (os.getenv("SARVAM_STT_MODEL") or "saaras:v4").strip() or "saaras:v4"

    if not audio_bytes:
        raise SarvamAPIError("Uploaded audio file is empty.")

    form_data: Dict[str, str] = {
        "model": stt_model,
        "mode": "transcribe",
    }
    if language_code and language_code != "auto":
        form_data["language_code"] = language_code

    headers = {
        "api-subscription-key": api_key,
    }
    files = {
        "file": (filename, audio_bytes, content_type),
    }

    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(
                SARVAM_STT_URL,
                headers=headers,
                data=form_data,
                files=files,
            )
    except httpx.RequestError as exc:
        raise SarvamAPIError(f"Could not reach Sarvam Saaras API: {exc}") from exc

    if response.status_code != 200:
        detail = response.text[:300]
        raise SarvamAPIError(
            f"Sarvam Saaras API returned HTTP {response.status_code}: {detail}"
        )

    try:
        data = response.json()
        transcript = str(data.get("transcript", "")).strip()
    except (ValueError, TypeError) as exc:
        raise SarvamAPIError(
            "Sarvam Saaras API returned an unreadable response."
        ) from exc

    if not transcript:
        raise SarvamAPIError(
            "No speech was detected in the recording. Please try speaking a little closer to your microphone."
        )

    return {
        "transcript": transcript,
        "language_code": data.get("language_code") or language_code or "en-IN",
        "model_used": stt_model,
    }


async def synthesize_speech(
    *,
    text: str,
    language_code: str = "en-IN",
    speaker: Optional[str] = None,
) -> Dict[str, Any]:
    """Generate playable WAV speech using Sarvam Bulbul."""
    api_key, _ = _get_sarvam_config()
    tts_model = (os.getenv("SARVAM_TTS_MODEL") or "bulbul:v3").strip() or "bulbul:v3"
    tts_speaker = (
        (speaker or os.getenv("SARVAM_TTS_SPEAKER") or "shubh").strip() or "shubh"
    )

    if language_code not in SUPPORTED_VOICE_CODES:
        raise SarvamAPIError(f"Unsupported language code for Bulbul TTS: {language_code}")

    speakable_text, truncated = _clean_text_for_speech(text, max_chars=2400)
    if not speakable_text:
        raise SarvamAPIError("There is no readable text to convert to speech.")

    payload = {
        "text": speakable_text,
        "target_language_code": language_code,
        "speaker": tts_speaker,
        "model": tts_model,
    }
    headers = {
        "api-subscription-key": api_key,
        "Content-Type": "application/json",
    }

    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(SARVAM_TTS_URL, headers=headers, json=payload)
    except httpx.RequestError as exc:
        raise SarvamAPIError(f"Could not reach Sarvam Bulbul API: {exc}") from exc

    if response.status_code != 200:
        detail = response.text[:300]
        raise SarvamAPIError(
            f"Sarvam Bulbul API returned HTTP {response.status_code}: {detail}"
        )

    try:
        data = response.json()
        audios = data.get("audios") or []
        audio_b64 = audios[0] if audios else ""
    except (ValueError, TypeError, IndexError) as exc:
        raise SarvamAPIError(
            "Sarvam Bulbul API returned an unreadable audio response."
        ) from exc

    if not audio_b64:
        raise SarvamAPIError("Sarvam Bulbul API did not return audio data.")

    return {
        "audio_base64": audio_b64,
        "content_type": "audio/wav",
        "language_code": language_code,
        "speaker": tts_speaker,
        "model_used": tts_model,
        "truncated": truncated,
    }
