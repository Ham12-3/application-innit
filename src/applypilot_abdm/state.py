"""SQLite wrapper for the jobs pipeline.

Schema matches the plan's Section 6. Public helpers:
    init_db, add_job, get_job, update_job, get_jobs_at_stage,
    count_applications_today, mark_applied, mark_failed, all_jobs.
"""

from __future__ import annotations

import hashlib
import json
import sqlite3
from collections.abc import Iterable, Iterator
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS jobs (
    id                       TEXT PRIMARY KEY,
    url                      TEXT UNIQUE NOT NULL,
    company                  TEXT NOT NULL,
    role                     TEXT NOT NULL,
    location                 TEXT,
    ats_type                 TEXT,
    jd_text                  TEXT,
    discovered_at            TIMESTAMP,
    enriched_at              TIMESTAMP,
    scored_at                TIMESTAMP,
    score                    INTEGER,
    score_breakdown          TEXT,
    tailored_at              TIMESTAMP,
    cv_path                  TEXT,
    cover_letter_path        TEXT,
    cover_written_at         TIMESTAMP,
    applied_at               TIMESTAMP,
    status                   TEXT DEFAULT 'discovered',
    failure_reason           TEXT,
    submitted_form_snapshot  TEXT,
    dry_run                  INTEGER DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_status        ON jobs(status);
CREATE INDEX IF NOT EXISTS idx_score         ON jobs(score);
CREATE INDEX IF NOT EXISTS idx_applied_date  ON jobs(applied_at);
"""


VALID_STATUSES = {
    "discovered",
    "enriched",
    "scored",
    "tailored",
    "covered",
    "ready",
    "applied",
    "failed",
    "skipped",
}

_JSON_COLUMNS = {"score_breakdown", "submitted_form_snapshot"}


def job_id_from_url(url: str) -> str:
    return hashlib.sha256(url.encode("utf-8")).hexdigest()[:16]


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


@contextmanager
def _connect(db_path: Path) -> Iterator[sqlite3.Connection]:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db(db_path: Path) -> None:
    with _connect(db_path) as conn:
        conn.executescript(SCHEMA_SQL)


def _row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
    d = dict(row)
    for col in _JSON_COLUMNS:
        val = d.get(col)
        if val:
            d[col] = json.loads(val)
    return d


def _serialise_value(col: str, value: Any) -> Any:
    if col in _JSON_COLUMNS and value is not None and not isinstance(value, str):
        return json.dumps(value)
    return value


def add_job(db_path: Path, job: dict[str, Any]) -> bool:
    """Insert a new discovered job. Returns True if inserted, False if URL already exists."""
    url = job["url"]
    jid = job.get("id") or job_id_from_url(url)
    with _connect(db_path) as conn:
        try:
            conn.execute(
                """
                INSERT INTO jobs (id, url, company, role, location, ats_type,
                                  discovered_at, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'discovered')
                """,
                (
                    jid,
                    url,
                    job["company"],
                    job["role"],
                    job.get("location"),
                    job.get("ats_type"),
                    _now(),
                ),
            )
            return True
        except sqlite3.IntegrityError:
            return False


def get_job(db_path: Path, job_id: str) -> dict[str, Any] | None:
    with _connect(db_path) as conn:
        row = conn.execute("SELECT * FROM jobs WHERE id = ?", (job_id,)).fetchone()
    return _row_to_dict(row) if row else None


def update_job(db_path: Path, job_id: str, **fields: Any) -> None:
    if not fields:
        return
    if "status" in fields and fields["status"] not in VALID_STATUSES:
        raise ValueError(f"Invalid status: {fields['status']}")
    cols = list(fields.keys())
    assignments = ", ".join(f"{c} = ?" for c in cols)
    values = [_serialise_value(c, fields[c]) for c in cols]
    values.append(job_id)
    with _connect(db_path) as conn:
        conn.execute(f"UPDATE jobs SET {assignments} WHERE id = ?", values)


def get_jobs_at_stage(
    db_path: Path,
    status: str,
    *,
    min_score: int | None = None,
) -> list[dict[str, Any]]:
    if status not in VALID_STATUSES:
        raise ValueError(f"Invalid status: {status}")
    query = "SELECT * FROM jobs WHERE status = ?"
    params: list[Any] = [status]
    if min_score is not None:
        query += " AND score >= ?"
        params.append(min_score)
    query += " ORDER BY score DESC NULLS LAST, discovered_at DESC"
    with _connect(db_path) as conn:
        rows = conn.execute(query, params).fetchall()
    return [_row_to_dict(r) for r in rows]


def count_applications_today(db_path: Path) -> int:
    with _connect(db_path) as conn:
        row = conn.execute(
            """
            SELECT COUNT(*) AS n FROM jobs
            WHERE applied_at IS NOT NULL
              AND date(applied_at) = date('now')
            """
        ).fetchone()
    return int(row["n"])


def mark_applied(
    db_path: Path,
    job_id: str,
    *,
    submitted_form_snapshot: dict[str, Any] | None = None,
    dry_run: bool = False,
) -> None:
    fields: dict[str, Any] = {
        "status": "applied",
        "applied_at": _now(),
        "dry_run": 1 if dry_run else 0,
    }
    if submitted_form_snapshot is not None:
        fields["submitted_form_snapshot"] = submitted_form_snapshot
    if dry_run:
        fields["applied_at"] = None
        fields["status"] = "ready"
    update_job(db_path, job_id, **fields)


def mark_failed(db_path: Path, job_id: str, reason: str) -> None:
    update_job(db_path, job_id, status="failed", failure_reason=reason)


def all_jobs(db_path: Path) -> list[dict[str, Any]]:
    with _connect(db_path) as conn:
        rows = conn.execute(
            "SELECT * FROM jobs ORDER BY score DESC NULLS LAST, discovered_at DESC"
        ).fetchall()
    return [_row_to_dict(r) for r in rows]


def bulk_add_jobs(db_path: Path, jobs: Iterable[dict[str, Any]]) -> int:
    """Return count of newly inserted jobs."""
    inserted = 0
    for job in jobs:
        if add_job(db_path, job):
            inserted += 1
    return inserted
