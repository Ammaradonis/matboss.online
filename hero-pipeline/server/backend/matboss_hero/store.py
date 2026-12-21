"""The hero's own small SQLite database (separate from the app's main database: nothing here migrates it).

calls  one row per call found in the R2 bucket (keyed by Twilio CallSid), and how far the pipeline got with it
picks  one question -> answer pair Ollama proposed, its rendered clips, its school, and the reviewer's verdict
kv     settings and state: the spreadsheet id, the parsed school rows, the last run, the last publish
"""

from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Iterator, Optional

from .config import ensure_dirs

SCHEMA = """
CREATE TABLE IF NOT EXISTS kv (
    k TEXT PRIMARY KEY,
    v TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS calls (
    id TEXT PRIMARY KEY,
    r2_key TEXT NOT NULL,
    size INTEGER NOT NULL DEFAULT 0,
    uploaded TEXT,
    recorded_at TEXT,
    to_number TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'new',
    reason TEXT NOT NULL DEFAULT '',
    attempts INTEGER NOT NULL DEFAULT 0,
    duration REAL,
    channels INTEGER,
    seller TEXT,
    transcript TEXT,
    match TEXT,
    updated TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS calls_status ON calls(status, uploaded);
CREATE TABLE IF NOT EXISTS picks (
    id TEXT PRIMARY KEY,
    call_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    score INTEGER NOT NULL DEFAULT 0,
    theme TEXT NOT NULL DEFAULT '',
    why TEXT NOT NULL DEFAULT '',
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    school TEXT,
    created TEXT NOT NULL,
    decided TEXT,
    published TEXT
);
CREATE INDEX IF NOT EXISTS picks_status ON picks(status, created);
"""


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


@contextmanager
def db() -> Iterator[sqlite3.Connection]:
    s = ensure_dirs()
    conn = sqlite3.connect(s.db_path, timeout=30)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA journal_mode=WAL")
        conn.executescript(SCHEMA)
        yield conn
        conn.commit()
    finally:
        conn.close()


# --- key/value ---------------------------------------------------------------------------------------------


def kv_get(key: str, default: Any = None) -> Any:
    with db() as conn:
        row = conn.execute("SELECT v FROM kv WHERE k = ?", (key,)).fetchone()
    return json.loads(row["v"]) if row else default


def kv_set(key: str, value: Any) -> None:
    with db() as conn:
        conn.execute("INSERT INTO kv(k, v) VALUES(?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v",
                     (key, json.dumps(value, ensure_ascii=False)))


def kv_delete(key: str) -> None:
    with db() as conn:
        conn.execute("DELETE FROM kv WHERE k = ?", (key,))


# --- calls -------------------------------------------------------------------------------------------------

_JSON_CALL_FIELDS = ("transcript", "match")


def _call(row: sqlite3.Row | None) -> Optional[dict[str, Any]]:
    if row is None:
        return None
    out = dict(row)
    for key in _JSON_CALL_FIELDS:
        out[key] = json.loads(out[key]) if out.get(key) else None
    return out


def add_call(call_id: str, r2_key: str, size: int, uploaded: str, recorded_at: Optional[str],
             to_number: str) -> bool:
    """Insert a newly seen call. Returns False when it was already known (nothing is changed then)."""
    with db() as conn:
        cur = conn.execute(
            "INSERT OR IGNORE INTO calls(id, r2_key, size, uploaded, recorded_at, to_number, status, updated) "
            "VALUES(?, ?, ?, ?, ?, ?, 'new', ?)",
            (call_id, r2_key, size, uploaded, recorded_at, to_number or "", now()))
        return cur.rowcount > 0


def get_call(call_id: str) -> Optional[dict[str, Any]]:
    with db() as conn:
        return _call(conn.execute("SELECT * FROM calls WHERE id = ?", (call_id,)).fetchone())


def update_call(call_id: str, **fields: Any) -> None:
    if not fields:
        return
    for key in _JSON_CALL_FIELDS:
        if key in fields and fields[key] is not None and not isinstance(fields[key], str):
            fields[key] = json.dumps(fields[key], ensure_ascii=False)
    fields["updated"] = now()
    cols = ", ".join(f"{k} = ?" for k in fields)
    with db() as conn:
        conn.execute(f"UPDATE calls SET {cols} WHERE id = ?", (*fields.values(), call_id))


def calls_to_process(limit: int, max_attempts: int = 3) -> list[dict[str, Any]]:
    """New calls first (newest upload first, so a call made today is never stuck behind the backlog), then
    failures that still have attempts left."""
    with db() as conn:
        rows = conn.execute(
            "SELECT * FROM calls WHERE status = 'new' OR (status = 'failed' AND attempts < ?) "
            "ORDER BY status = 'failed', uploaded DESC LIMIT ?", (max_attempts, limit)).fetchall()
    return [_call(r) for r in rows]


def call_counts() -> dict[str, int]:
    with db() as conn:
        rows = conn.execute("SELECT status, COUNT(*) AS n FROM calls GROUP BY status").fetchall()
    return {r["status"]: r["n"] for r in rows}


# --- picks -------------------------------------------------------------------------------------------------

_JSON_PICK_FIELDS = ("question", "answer", "school")


def _pick(row: sqlite3.Row | None) -> Optional[dict[str, Any]]:
    if row is None:
        return None
    out = dict(row)
    for key in _JSON_PICK_FIELDS:
        out[key] = json.loads(out[key]) if out.get(key) else None
    return out


def add_pick(pick: dict[str, Any]) -> None:
    with db() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO picks(id, call_id, status, score, theme, why, question, answer, school, created) "
            "VALUES(?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?)",
            (pick["id"], pick["call_id"], int(pick.get("score") or 0), pick.get("theme") or "",
             pick.get("why") or "", json.dumps(pick["question"], ensure_ascii=False),
             json.dumps(pick["answer"], ensure_ascii=False),
             json.dumps(pick.get("school"), ensure_ascii=False) if pick.get("school") else None, now()))


def get_pick(pick_id: str) -> Optional[dict[str, Any]]:
    with db() as conn:
        return _pick(conn.execute("SELECT * FROM picks WHERE id = ?", (pick_id,)).fetchone())


def update_pick(pick_id: str, **fields: Any) -> None:
    if not fields:
        return
    for key in _JSON_PICK_FIELDS:
        if key in fields and fields[key] is not None and not isinstance(fields[key], str):
            fields[key] = json.dumps(fields[key], ensure_ascii=False)
    cols = ", ".join(f"{k} = ?" for k in fields)
    with db() as conn:
        conn.execute(f"UPDATE picks SET {cols} WHERE id = ?", (*fields.values(), pick_id))


def list_picks(status: str = "pending", limit: int = 50, offset: int = 0) -> list[dict[str, Any]]:
    with db() as conn:
        if status == "all":
            rows = conn.execute("SELECT * FROM picks ORDER BY created DESC LIMIT ? OFFSET ?",
                                (limit, offset)).fetchall()
        else:
            order = "score DESC, created DESC" if status == "pending" else "decided DESC, created DESC"
            rows = conn.execute(f"SELECT * FROM picks WHERE status = ? ORDER BY {order} LIMIT ? OFFSET ?",
                                (status, limit, offset)).fetchall()
    return [_pick(r) for r in rows]


def pick_counts() -> dict[str, int]:
    with db() as conn:
        rows = conn.execute("SELECT status, COUNT(*) AS n FROM picks GROUP BY status").fetchall()
    return {r["status"]: r["n"] for r in rows}
