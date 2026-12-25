import json
import os
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_DB_PATH = BASE_DIR / "lumora.db"


def get_db_path() -> str:
    url = os.getenv("DATABASE_URL", "")
    if url.startswith("sqlite:///"):
        return url.replace("sqlite:///", "", 1)
    return str(DEFAULT_DB_PATH)


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(get_db_path())
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with get_connection() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS roadmaps (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                skill_name TEXT NOT NULL,
                level TEXT NOT NULL,
                learning_goal TEXT NOT NULL,
                daily_study_minutes INTEGER NOT NULL,
                duration_days INTEGER NOT NULL,
                title TEXT NOT NULL,
                summary TEXT NOT NULL,
                days_json TEXT NOT NULL,
                model_used TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.commit()


def _row_to_dict(row: sqlite3.Row) -> Dict[str, Any]:
    return {
        "id": row["id"],
        "skill_name": row["skill_name"],
        "level": row["level"],
        "learning_goal": row["learning_goal"],
        "daily_study_minutes": row["daily_study_minutes"],
        "duration_days": row["duration_days"],
        "title": row["title"],
        "summary": row["summary"],
        "days": json.loads(row["days_json"]),
        "model_used": row["model_used"],
        "created_at": row["created_at"],
    }


def save_roadmap(
    *,
    skill_name: str,
    level: str,
    learning_goal: str,
    daily_study_minutes: int,
    duration_days: int,
    title: str,
    summary: str,
    days: List[Dict[str, Any]],
    model_used: str,
) -> Dict[str, Any]:
    created_at = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO roadmaps (
                skill_name, level, learning_goal, daily_study_minutes,
                duration_days, title, summary, days_json, model_used, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                skill_name,
                level,
                learning_goal,
                daily_study_minutes,
                duration_days,
                title,
                summary,
                json.dumps(days),
                model_used,
                created_at,
            ),
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM roadmaps WHERE id = ?", (cur.lastrowid,)
        ).fetchone()
    return _row_to_dict(row)


def list_roadmaps() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM roadmaps ORDER BY id DESC"
        ).fetchall()
    return [_row_to_dict(row) for row in rows]


def get_roadmap(roadmap_id: int) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM roadmaps WHERE id = ?", (roadmap_id,)
        ).fetchone()
    return _row_to_dict(row) if row else None


def delete_roadmap(roadmap_id: int) -> bool:
    with get_connection() as conn:
        cur = conn.execute("DELETE FROM roadmaps WHERE id = ?", (roadmap_id,))
        conn.commit()
        return cur.rowcount > 0
