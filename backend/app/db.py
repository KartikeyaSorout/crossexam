from __future__ import annotations

import json
import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator

from .models import SessionState, SessionSummary


def _resolve_db_path() -> Path:
    custom = os.environ.get("CROSSEXAM_DB_PATH")
    if custom:
        return Path(custom)
    if os.environ.get("VERCEL"):
        return Path("/tmp/crossexam.db")
    return Path(__file__).resolve().parent.parent / "crossexam.db"


DB_PATH = _resolve_db_path()


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


@contextmanager
def get_conn(db_path: Path = DB_PATH) -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db(db_path: Path = DB_PATH) -> None:
    with get_conn(db_path) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS sessions (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                mode TEXT NOT NULL,
                language TEXT NOT NULL,
                readiness_score INTEGER NOT NULL DEFAULT 0,
                completed INTEGER NOT NULL DEFAULT 0,
                state_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )


def save_session(state: SessionState, db_path: Path = DB_PATH) -> None:
    payload = state.model_dump_json()
    with get_conn(db_path) as conn:
        conn.execute(
            """
            INSERT INTO sessions (
                id, title, mode, language, readiness_score, completed, state_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                mode = excluded.mode,
                language = excluded.language,
                readiness_score = excluded.readiness_score,
                completed = excluded.completed,
                state_json = excluded.state_json,
                updated_at = excluded.updated_at
            """,
            (
                state.id,
                state.title,
                state.mode,
                state.language,
                state.readiness_score,
                int(state.completed),
                payload,
                state.created_at,
                state.updated_at,
            ),
        )


def load_session(session_id: str, db_path: Path = DB_PATH) -> SessionState | None:
    with get_conn(db_path) as conn:
        row = conn.execute(
            "SELECT state_json FROM sessions WHERE id = ?", (session_id,)
        ).fetchone()
    if not row:
        return None
    return SessionState.model_validate_json(row["state_json"])


def list_sessions(limit: int = 20, db_path: Path = DB_PATH) -> list[SessionSummary]:
    with get_conn(db_path) as conn:
        rows = conn.execute(
            "SELECT state_json FROM sessions ORDER BY updated_at DESC LIMIT ?",
            (limit,),
        ).fetchall()
    summaries: list[SessionSummary] = []
    for row in rows:
        data = json.loads(row["state_json"])
        concepts = data.get("concepts", [])
        mastered = sum(1 for c in concepts if c.get("status") == "mastered")
        summaries.append(
            SessionSummary(
                id=data["id"],
                title=data["title"],
                mode=data["mode"],
                readiness_score=data.get("readiness_score", 0),
                completed=bool(data.get("completed", False)),
                concept_count=len(concepts),
                mastered_count=mastered,
                updated_at=data["updated_at"],
            )
        )
    return summaries
