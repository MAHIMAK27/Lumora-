import json
import os
import re
from pathlib import Path
from typing import Any, Dict

import httpx
from dotenv import load_dotenv

ENV_PATH = Path(__file__).resolve().parent / ".env"
load_dotenv(dotenv_path=ENV_PATH)

SARVAM_API_URL = "https://api.sarvam.ai/v2/chat/completions"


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


async def generate_learning_roadmap(
    *,
    skill_name: str,
    level: str,
    learning_goal: str,
    daily_study_minutes: int,
    duration_days: int,
) -> Dict[str, Any]:
    api_key = os.getenv("SARVAM_API_KEY")
    if not api_key or not api_key.strip() or api_key.strip() == "your_sarvam_api_key_here":
        raise SarvamConfigError(
            "SARVAM_API_KEY is not configured. Add your real Sarvam API key to backend/.env and restart the server."
        )
    api_key = api_key.strip()

    model = (os.getenv("SARVAM_MODEL") or "sarvam-105b").strip() or "sarvam-105b"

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

    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "temperature": 0.4,
        "max_tokens": 4096 if duration_days <= 14 else 8192,
    }

    headers = {
        "api-subscription-key": api_key,
        "Content-Type": "application/json",
    }

    try:
        async with httpx.AsyncClient(timeout=90.0) as client:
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
        parsed = _extract_json_object(content)
    except (KeyError, IndexError, TypeError, json.JSONDecodeError) as exc:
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
