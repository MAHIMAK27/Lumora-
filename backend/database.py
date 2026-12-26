import json
import os
import sqlite3
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_DB_PATH = BASE_DIR / "lumora.db"


def get_db_path() -> str:
    url = os.getenv("DATABASE_URL", "").strip()
    if url.startswith("sqlite:///"):
        raw_path = url.replace("sqlite:///", "", 1)
        p = Path(raw_path)
        if not p.is_absolute():
            return str((BASE_DIR / p).resolve())
        return str(p)
    return str(DEFAULT_DB_PATH)


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(get_db_path())
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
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
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS tutor_conversations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                skill_name TEXT NOT NULL,
                level TEXT NOT NULL,
                learning_goal TEXT NOT NULL,
                roadmap_id INTEGER,
                day_number INTEGER,
                topic TEXT,
                model_used TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (roadmap_id) REFERENCES roadmaps(id) ON DELETE SET NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS tutor_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                conversation_id INTEGER NOT NULL,
                role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
                content TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (conversation_id) REFERENCES tutor_conversations(id) ON DELETE CASCADE
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS quizzes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                skill_name TEXT NOT NULL,
                topic TEXT,
                difficulty TEXT NOT NULL,
                roadmap_id INTEGER,
                day_number INTEGER,
                question_count INTEGER NOT NULL,
                questions_json TEXT NOT NULL,
                user_answers_json TEXT,
                score_percent REAL,
                correct_count INTEGER,
                incorrect_count INTEGER,
                weak_topics_json TEXT,
                recommendations_json TEXT,
                status TEXT NOT NULL DEFAULT 'in_progress' CHECK(status IN ('in_progress', 'completed')),
                model_used TEXT NOT NULL,
                created_at TEXT NOT NULL,
                completed_at TEXT,
                FOREIGN KEY (roadmap_id) REFERENCES roadmaps(id) ON DELETE SET NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS roadmap_completions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                roadmap_id INTEGER NOT NULL,
                day_number INTEGER NOT NULL,
                study_minutes INTEGER NOT NULL DEFAULT 0,
                completed_at TEXT NOT NULL,
                UNIQUE(roadmap_id, day_number),
                FOREIGN KEY (roadmap_id) REFERENCES roadmaps(id) ON DELETE CASCADE
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS learning_sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                activity_type TEXT NOT NULL CHECK(activity_type IN ('roadmap_day', 'tutor_chat', 'quiz', 'manual_study')),
                skill_name TEXT NOT NULL,
                duration_minutes INTEGER NOT NULL DEFAULT 0,
                reference_id INTEGER,
                activity_date TEXT NOT NULL,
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


def _get_completed_days_map(conn: sqlite3.Connection) -> Dict[int, List[int]]:
    rows = conn.execute(
        "SELECT roadmap_id, day_number FROM roadmap_completions ORDER BY day_number ASC"
    ).fetchall()
    mapping: Dict[int, List[int]] = {}
    for row in rows:
        mapping.setdefault(row["roadmap_id"], []).append(row["day_number"])
    return mapping


def list_roadmaps() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM roadmaps ORDER BY id DESC"
        ).fetchall()
        completed_map = _get_completed_days_map(conn)
    result = []
    for row in rows:
        item = _row_to_dict(row)
        item["completed_days"] = completed_map.get(item["id"], [])
        result.append(item)
    return result


def get_roadmap(roadmap_id: int) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM roadmaps WHERE id = ?", (roadmap_id,)
        ).fetchone()
        if not row:
            return None
        comp_rows = conn.execute(
            "SELECT day_number FROM roadmap_completions WHERE roadmap_id = ? ORDER BY day_number ASC",
            (roadmap_id,),
        ).fetchall()
    item = _row_to_dict(row)
    item["completed_days"] = [r["day_number"] for r in comp_rows]
    return item


def delete_roadmap(roadmap_id: int) -> bool:
    with get_connection() as conn:
        cur = conn.execute("DELETE FROM roadmaps WHERE id = ?", (roadmap_id,))
        conn.commit()
        return cur.rowcount > 0


# ---------- AI Tutor Conversation & Message Helpers ----------

def _conversation_row_to_dict(row: sqlite3.Row, message_count: int = 0) -> Dict[str, Any]:
    return {
        "id": row["id"],
        "title": row["title"],
        "skill_name": row["skill_name"],
        "level": row["level"],
        "learning_goal": row["learning_goal"],
        "roadmap_id": row["roadmap_id"],
        "day_number": row["day_number"],
        "topic": row["topic"],
        "model_used": row["model_used"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
        "message_count": message_count,
    }


def _message_row_to_dict(row: sqlite3.Row) -> Dict[str, Any]:
    return {
        "id": row["id"],
        "conversation_id": row["conversation_id"],
        "role": row["role"],
        "content": row["content"],
        "created_at": row["created_at"],
    }


def create_tutor_conversation(
    *,
    title: str,
    skill_name: str,
    level: str,
    learning_goal: str,
    roadmap_id: Optional[int],
    day_number: Optional[int],
    topic: Optional[str],
    model_used: str,
) -> Dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO tutor_conversations (
                title, skill_name, level, learning_goal,
                roadmap_id, day_number, topic, model_used, created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                title,
                skill_name,
                level,
                learning_goal,
                roadmap_id,
                day_number,
                topic,
                model_used,
                now,
                now,
            ),
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM tutor_conversations WHERE id = ?", (cur.lastrowid,)
        ).fetchone()
    return _conversation_row_to_dict(row, message_count=0)


def list_tutor_conversations() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT c.*, COUNT(m.id) AS message_count
            FROM tutor_conversations c
            LEFT JOIN tutor_messages m ON m.conversation_id = c.id
            GROUP BY c.id
            ORDER BY c.updated_at DESC, c.id DESC
            """
        ).fetchall()
    return [_conversation_row_to_dict(row, message_count=row["message_count"]) for row in rows]


def get_tutor_conversation(conversation_id: int) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        conv = conn.execute(
            "SELECT * FROM tutor_conversations WHERE id = ?", (conversation_id,)
        ).fetchone()
        if not conv:
            return None
        msgs = conn.execute(
            "SELECT * FROM tutor_messages WHERE conversation_id = ? ORDER BY id ASC",
            (conversation_id,),
        ).fetchall()
    result = _conversation_row_to_dict(conv, message_count=len(msgs))
    result["messages"] = [_message_row_to_dict(m) for m in msgs]
    return result


def add_tutor_message(
    *,
    conversation_id: int,
    role: str,
    content: str,
) -> Dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO tutor_messages (conversation_id, role, content, created_at)
            VALUES (?, ?, ?, ?)
            """,
            (conversation_id, role, content, now),
        )
        conn.execute(
            "UPDATE tutor_conversations SET updated_at = ? WHERE id = ?",
            (now, conversation_id),
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM tutor_messages WHERE id = ?", (cur.lastrowid,)
        ).fetchone()
    return _message_row_to_dict(row)


def delete_tutor_conversation(conversation_id: int) -> bool:
    with get_connection() as conn:
        conn.execute(
            "DELETE FROM tutor_messages WHERE conversation_id = ?", (conversation_id,)
        )
        cur = conn.execute(
            "DELETE FROM tutor_conversations WHERE id = ?", (conversation_id,)
        )
        conn.commit()
        return cur.rowcount > 0


# ---------- Practice Arena Quiz Helpers ----------

def _compute_topic_performance(
    questions: List[Dict[str, Any]],
    user_answers: Optional[Dict[str, int]],
    fallback_topic: str,
) -> List[Dict[str, Any]]:
    if not user_answers:
        return []
    stats: Dict[str, Dict[str, int]] = {}
    for q in questions:
        topic = q.get("subtopic") or fallback_topic
        bucket = stats.setdefault(topic, {"correct": 0, "total": 0})
        bucket["total"] += 1
        qid = str(q["id"])
        if user_answers.get(qid) == q.get("correct_index"):
            bucket["correct"] += 1
    result = []
    for topic, vals in stats.items():
        pct = round((vals["correct"] / vals["total"]) * 100, 1) if vals["total"] > 0 else 0.0
        result.append(
            {
                "topic": topic,
                "correct": vals["correct"],
                "total": vals["total"],
                "accuracy_percent": pct,
            }
        )
    return sorted(result, key=lambda item: (item["accuracy_percent"], item["topic"]))


def _quiz_row_to_dict(row: sqlite3.Row, include_answers: bool = False) -> Dict[str, Any]:
    raw_questions = json.loads(row["questions_json"])
    user_answers = json.loads(row["user_answers_json"]) if row["user_answers_json"] else None
    if include_answers or row["status"] == "completed":
        questions = raw_questions
    else:
        questions = [
            {
                "id": q["id"],
                "question": q["question"],
                "options": q["options"],
                "difficulty": q.get("difficulty", row["difficulty"]),
                "subtopic": q.get("subtopic", row["topic"] or row["skill_name"]),
            }
            for q in raw_questions
        ]

    topic_performance = (
        _compute_topic_performance(raw_questions, user_answers, row["topic"] or row["skill_name"])
        if row["status"] == "completed"
        else []
    )

    return {
        "id": row["id"],
        "title": row["title"],
        "skill_name": row["skill_name"],
        "topic": row["topic"],
        "difficulty": row["difficulty"],
        "roadmap_id": row["roadmap_id"],
        "day_number": row["day_number"],
        "question_count": row["question_count"],
        "questions": questions,
        "user_answers": user_answers,
        "score_percent": row["score_percent"],
        "correct_count": row["correct_count"],
        "incorrect_count": row["incorrect_count"],
        "topic_performance": topic_performance,
        "weak_topics": json.loads(row["weak_topics_json"]) if row["weak_topics_json"] else [],
        "recommendations": json.loads(row["recommendations_json"]) if row["recommendations_json"] else [],
        "status": row["status"],
        "model_used": row["model_used"],
        "created_at": row["created_at"],
        "completed_at": row["completed_at"],
    }


def create_quiz(
    *,
    title: str,
    skill_name: str,
    topic: Optional[str],
    difficulty: str,
    roadmap_id: Optional[int],
    day_number: Optional[int],
    questions: List[Dict[str, Any]],
    model_used: str,
) -> Dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO quizzes (
                title, skill_name, topic, difficulty, roadmap_id, day_number,
                question_count, questions_json, status, model_used, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'in_progress', ?, ?)
            """,
            (
                title,
                skill_name,
                topic,
                difficulty,
                roadmap_id,
                day_number,
                len(questions),
                json.dumps(questions),
                model_used,
                now,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM quizzes WHERE id = ?", (cur.lastrowid,)).fetchone()
    return _quiz_row_to_dict(row, include_answers=False)


def list_quizzes() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM quizzes ORDER BY id DESC"
        ).fetchall()
    return [_quiz_row_to_dict(row, include_answers=False) for row in rows]


def get_quiz(quiz_id: int, include_answers: bool = False) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM quizzes WHERE id = ?", (quiz_id,)).fetchone()
    return _quiz_row_to_dict(row, include_answers=include_answers) if row else None


def submit_quiz_attempt(
    *,
    quiz_id: int,
    user_answers: Dict[str, int],
    score_percent: float,
    correct_count: int,
    incorrect_count: int,
    weak_topics: List[str],
    recommendations: List[str],
) -> Optional[Dict[str, Any]]:
    completed_at = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        cur = conn.execute(
            """
            UPDATE quizzes
            SET user_answers_json = ?,
                score_percent = ?,
                correct_count = ?,
                incorrect_count = ?,
                weak_topics_json = ?,
                recommendations_json = ?,
                status = 'completed',
                completed_at = ?
            WHERE id = ? AND status = 'in_progress'
            """,
            (
                json.dumps(user_answers),
                score_percent,
                correct_count,
                incorrect_count,
                json.dumps(weak_topics),
                json.dumps(recommendations),
                completed_at,
                quiz_id,
            ),
        )
        conn.commit()
        if cur.rowcount == 0:
            return None
        row = conn.execute("SELECT * FROM quizzes WHERE id = ?", (quiz_id,)).fetchone()
    return _quiz_row_to_dict(row, include_answers=True)


def delete_quiz(quiz_id: int) -> bool:
    with get_connection() as conn:
        conn.execute(
            "DELETE FROM learning_sessions WHERE activity_type = 'quiz' AND reference_id = ?",
            (quiz_id,),
        )
        cur = conn.execute("DELETE FROM quizzes WHERE id = ?", (quiz_id,))
        conn.commit()
        return cur.rowcount > 0


# ---------- Learning Progress & Analytics Helpers ----------

def log_learning_session(
    *,
    activity_type: str,
    skill_name: str,
    duration_minutes: int,
    reference_id: Optional[int] = None,
    activity_date: Optional[str] = None,
    dedupe_same_day: bool = False,
) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    day_str = activity_date or now.date().isoformat()
    created_at = now.isoformat()
    duration = max(0, int(duration_minutes))

    with get_connection() as conn:
        if dedupe_same_day and reference_id is not None:
            existing = conn.execute(
                """
                SELECT * FROM learning_sessions
                WHERE activity_type = ? AND reference_id = ? AND activity_date = ?
                """,
                (activity_type, reference_id, day_str),
            ).fetchone()
            if existing:
                conn.execute(
                    """
                    UPDATE learning_sessions
                    SET duration_minutes = MAX(duration_minutes, ?)
                    WHERE id = ?
                    """,
                    (duration, existing["id"]),
                )
                conn.commit()
                updated = conn.execute(
                    "SELECT * FROM learning_sessions WHERE id = ?", (existing["id"],)
                ).fetchone()
                return dict(updated)

        cur = conn.execute(
            """
            INSERT INTO learning_sessions (
                activity_type, skill_name, duration_minutes,
                reference_id, activity_date, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (activity_type, skill_name, duration, reference_id, day_str, created_at),
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM learning_sessions WHERE id = ?", (cur.lastrowid,)
        ).fetchone()
    return dict(row)


def set_roadmap_day_completion(
    *,
    roadmap_id: int,
    day_number: int,
    completed: bool,
    study_minutes: Optional[int] = None,
) -> Optional[Dict[str, Any]]:
    roadmap = get_roadmap(roadmap_id)
    if not roadmap:
        return None
    day_obj = next((d for d in roadmap["days"] if d["day"] == day_number), None)
    if not day_obj:
        return None

    mins = int(study_minutes) if study_minutes is not None else int(day_obj.get("estimated_minutes") or roadmap["daily_study_minutes"] or 30)
    now = datetime.now(timezone.utc)
    day_str = now.date().isoformat()
    ref_key = roadmap_id * 1000 + day_number

    with get_connection() as conn:
        if completed:
            conn.execute(
                """
                INSERT INTO roadmap_completions (roadmap_id, day_number, study_minutes, completed_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(roadmap_id, day_number) DO UPDATE SET
                    study_minutes = excluded.study_minutes,
                    completed_at = excluded.completed_at
                """,
                (roadmap_id, day_number, mins, now.isoformat()),
            )
            existing = conn.execute(
                """
                SELECT id FROM learning_sessions
                WHERE activity_type = 'roadmap_day' AND reference_id = ?
                """,
                (ref_key,),
            ).fetchone()
            if not existing:
                conn.execute(
                    """
                    INSERT INTO learning_sessions (
                        activity_type, skill_name, duration_minutes,
                        reference_id, activity_date, created_at
                    )
                    VALUES ('roadmap_day', ?, ?, ?, ?, ?)
                    """,
                    (roadmap["skill_name"], mins, ref_key, day_str, now.isoformat()),
                )
        else:
            conn.execute(
                "DELETE FROM roadmap_completions WHERE roadmap_id = ? AND day_number = ?",
                (roadmap_id, day_number),
            )
            conn.execute(
                "DELETE FROM learning_sessions WHERE activity_type = 'roadmap_day' AND reference_id = ?",
                (ref_key,),
            )
        conn.commit()

    return get_roadmap(roadmap_id)


def _calculate_streaks(activity_dates: List[str]) -> Dict[str, Any]:
    unique_dates = sorted({d for d in activity_dates if d})
    if not unique_dates:
        return {"current_streak": 0, "longest_streak": 0, "active_dates": []}

    parsed_dates = sorted(date.fromisoformat(d) for d in unique_dates)
    longest = 1
    run = 1
    for i in range(1, len(parsed_dates)):
        if (parsed_dates[i] - parsed_dates[i - 1]).days == 1:
            run += 1
            if run > longest:
                longest = run
        else:
            run = 1

    date_set = set(parsed_dates)
    today = datetime.now(timezone.utc).date()
    anchor = today if today in date_set else (today - timedelta(days=1) if (today - timedelta(days=1)) in date_set else None)
    current = 0
    if anchor:
        cursor = anchor
        while cursor in date_set:
            current += 1
            cursor -= timedelta(days=1)

    return {
        "current_streak": current,
        "longest_streak": longest,
        "active_dates": unique_dates,
    }


def get_progress_analytics() -> Dict[str, Any]:
    with get_connection() as conn:
        roadmap_rows = conn.execute("SELECT * FROM roadmaps ORDER BY id DESC").fetchall()
        completed_map = _get_completed_days_map(conn)
        quiz_rows = conn.execute(
            "SELECT * FROM quizzes WHERE status = 'completed' ORDER BY completed_at ASC, id ASC"
        ).fetchall()
        session_rows = conn.execute(
            "SELECT * FROM learning_sessions ORDER BY activity_date ASC, id ASC"
        ).fetchall()
        tutor_conv_rows = conn.execute(
            "SELECT id, skill_name, created_at, updated_at FROM tutor_conversations ORDER BY id DESC"
        ).fetchall()
        tutor_msg_count = conn.execute(
            "SELECT COUNT(*) FROM tutor_messages"
        ).fetchone()[0]

    # Combine explicit learning_sessions with existing persisted activity dates (without double-counting)
    sessions_list = [dict(r) for r in session_rows]
    recorded_dates: List[str] = [s["activity_date"] for s in sessions_list]
    for q in quiz_rows:
        if q["completed_at"]:
            recorded_dates.append(q["completed_at"][:10])
    for conv in tutor_conv_rows:
        if conv["updated_at"]:
            recorded_dates.append(conv["updated_at"][:10])

    streak_info = _calculate_streaks(recorded_dates)

    # Roadmap completion
    roadmap_completion: List[Dict[str, Any]] = []
    total_roadmap_days = 0
    total_completed_days = 0
    skills_learning = set()
    skills_completed = set()

    for r in roadmap_rows:
        item = _row_to_dict(r)
        days = item["days"]
        total_days = len(days)
        comp_nums = sorted(completed_map.get(item["id"], []))
        comp_count = len([d for d in comp_nums if any(day["day"] == d for day in days)])
        pct = round((comp_count / total_days) * 100, 1) if total_days > 0 else 0.0

        total_roadmap_days += total_days
        total_completed_days += comp_count

        if comp_count >= total_days and total_days > 0:
            skills_completed.add(item["skill_name"])
        else:
            skills_learning.add(item["skill_name"])

        next_day_obj = next((d for d in days if d["day"] not in comp_nums), None)
        roadmap_completion.append(
            {
                "id": item["id"],
                "title": item["title"],
                "skill_name": item["skill_name"],
                "level": item["level"],
                "completed_days": comp_count,
                "total_days": total_days,
                "percent": pct,
                "next_day": (
                    {"day": next_day_obj["day"], "topic": next_day_obj["topic"]}
                    if next_day_obj
                    else None
                ),
            }
        )

    # Quizzes & aggregated topic-wise performance
    quiz_history: List[Dict[str, Any]] = []
    topic_stats: Dict[str, Dict[str, int]] = {}
    scores: List[float] = []

    for q in quiz_rows:
        q_dict = _quiz_row_to_dict(q, include_answers=True)
        score = float(q_dict["score_percent"] or 0.0)
        scores.append(score)
        quiz_history.append(
            {
                "id": q_dict["id"],
                "title": q_dict["title"],
                "skill_name": q_dict["skill_name"],
                "topic": q_dict["topic"],
                "difficulty": q_dict["difficulty"],
                "score_percent": score,
                "correct_count": q_dict["correct_count"],
                "incorrect_count": q_dict["incorrect_count"],
                "question_count": q_dict["question_count"],
                "completed_at": q_dict["completed_at"],
            }
        )
        for tp in q_dict["topic_performance"]:
            bucket = topic_stats.setdefault(tp["topic"], {"correct": 0, "total": 0})
            bucket["correct"] += tp["correct"]
            bucket["total"] += tp["total"]

    topic_performance = sorted(
        [
            {
                "topic": topic,
                "correct": vals["correct"],
                "total": vals["total"],
                "accuracy_percent": round((vals["correct"] / vals["total"]) * 100, 1)
                if vals["total"] > 0
                else 0.0,
            }
            for topic, vals in topic_stats.items()
        ],
        key=lambda item: (item["accuracy_percent"], item["topic"]),
    )

    avg_quiz_score = round(sum(scores) / len(scores), 1) if scores else None

    # Study time (strictly from real learning_sessions rows)
    total_study_minutes = sum(s["duration_minutes"] for s in sessions_list)

    # Daily learning activity (last 14 days)
    today = datetime.now(timezone.utc).date()
    daily_map: Dict[str, Dict[str, Any]] = {}
    for offset in range(13, -1, -1):
        d_str = (today - timedelta(days=offset)).isoformat()
        daily_map[d_str] = {"date": d_str, "sessions": 0, "minutes": 0}

    for s in sessions_list:
        d_str = s["activity_date"]
        if d_str in daily_map:
            daily_map[d_str]["sessions"] += 1
            daily_map[d_str]["minutes"] += s["duration_minutes"]

    daily_activity = list(daily_map.values())

    # Weekly study time (last 6 weeks)
    current_monday = today - timedelta(days=today.weekday())
    weekly_map: Dict[str, Dict[str, Any]] = {}
    for w_offset in range(5, -1, -1):
        wk_start = current_monday - timedelta(days=w_offset * 7)
        key = wk_start.isoformat()
        weekly_map[key] = {"week_start": key, "label": wk_start.strftime("%b %d"), "minutes": 0, "sessions": 0}

    for s in sessions_list:
        try:
            sd = date.fromisoformat(s["activity_date"])
        except ValueError:
            continue
        wk_start = (sd - timedelta(days=sd.weekday())).isoformat()
        if wk_start in weekly_map:
            weekly_map[wk_start]["minutes"] += s["duration_minutes"]
            weekly_map[wk_start]["sessions"] += 1

    weekly_study_time = list(weekly_map.values())

    # Overall progress percentage
    total_progress_percent = (
        round((total_completed_days / total_roadmap_days) * 100, 1)
        if total_roadmap_days > 0
        else 0.0
    )

    # Honest, data-driven recommendations (never claim mastery on insufficient data)
    recommendations: List[Dict[str, str]] = []
    weak_topics = [tp for tp in topic_performance if tp["accuracy_percent"] < 70]

    for wt in weak_topics[:3]:
        recommendations.append(
            {
                "type": "revise",
                "title": f"Revise {wt['topic']}",
                "detail": f"Current accuracy is {wt['accuracy_percent']}% ({wt['correct']}/{wt['total']}). Ask the AI Tutor for a simpler breakdown and examples.",
            }
        )

    next_roadmap = next((rm for rm in roadmap_completion if rm["next_day"]), None)
    if next_roadmap and next_roadmap["next_day"]:
        recommendations.append(
            {
                "type": "next_lesson",
                "title": f"Next lesson: Day {next_roadmap['next_day']['day']} — {next_roadmap['next_day']['topic']}",
                "detail": f"Continue your {next_roadmap['skill_name']} roadmap ({next_roadmap['completed_days']}/{next_roadmap['total_days']} days completed).",
            }
        )
    elif len(roadmap_completion) == 0:
        recommendations.append(
            {
                "type": "get_started",
                "title": "Create your first AI Roadmap",
                "detail": "Visit Skill Discovery to generate a personalized study plan and start tracking daily completion.",
            }
        )

    if len(scores) >= 2:
        diff = round(scores[-1] - scores[-2], 1)
        if diff > 0:
            recommendations.append(
                {
                    "type": "improvement",
                    "title": f"Quiz score improved by +{diff}%",
                    "detail": f"Your latest quiz ({scores[-1]}%) beat your previous attempt ({scores[-2]}%). Keep practicing regularly.",
                }
            )
        elif diff < 0:
            recommendations.append(
                {
                    "type": "focus",
                    "title": "Recent quiz score dipped",
                    "detail": f"Latest score was {scores[-1]}% vs {scores[-2]}% previously. Reviewing weak topics before the next attempt can help.",
                }
            )
    elif len(scores) == 1:
        recommendations.append(
            {
                "type": "data_note",
                "title": "Take one more quiz to track trends",
                "detail": "One completed quiz is not enough to assess mastery or score progression yet.",
            }
        )

    if streak_info["current_streak"] == 0:
        recommendations.append(
            {
                "type": "habit",
                "title": "Start a new learning streak today",
                "detail": "Complete one roadmap day, take a quiz, or log a focused study session to build momentum.",
            }
        )
    elif streak_info["current_streak"] >= 3:
        recommendations.append(
            {
                "type": "habit",
                "title": f"{streak_info['current_streak']}-day streak active",
                "detail": "Consistent short sessions beat cramming. Keep showing up daily!",
            }
        )

    return {
        "overall": {
            "total_progress_percent": total_progress_percent,
            "completed_days": total_completed_days,
            "total_roadmap_days": total_roadmap_days,
            "current_streak": streak_info["current_streak"],
            "longest_streak": streak_info["longest_streak"],
            "total_study_minutes": total_study_minutes,
            "quizzes_attempted": len(quiz_history),
            "average_quiz_score": avg_quiz_score,
            "skills_learning": len(skills_learning),
            "skills_completed": len(skills_completed),
            "tutor_conversations": len(tutor_conv_rows),
            "tutor_messages": tutor_msg_count,
        },
        "daily_activity": daily_activity,
        "weekly_study_time": weekly_study_time,
        "quiz_history": quiz_history,
        "topic_performance": topic_performance,
        "roadmap_completion": roadmap_completion,
        "recommendations": recommendations,
        "recent_sessions": list(reversed(sessions_list[-10:])),
    }
