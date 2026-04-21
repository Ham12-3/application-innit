"""Tests for the SQLite state wrapper."""

from __future__ import annotations

import sqlite3
from pathlib import Path

import pytest

from applypilot_abdm import state


@pytest.fixture
def db(tmp_path: Path) -> Path:
    db_path = tmp_path / "state.db"
    state.init_db(db_path)
    return db_path


def _sample(url: str = "https://boards.greenhouse.io/example/jobs/1") -> dict:
    return {
        "url": url,
        "company": "Example",
        "role": "Software Engineer",
        "location": "London",
        "ats_type": "greenhouse",
    }


def test_init_creates_jobs_table(db: Path) -> None:
    with sqlite3.connect(db) as conn:
        cols = {row[1] for row in conn.execute("PRAGMA table_info(jobs)")}
    assert {"id", "url", "company", "status", "applied_at"}.issubset(cols)


def test_add_job_inserts_and_dedups(db: Path) -> None:
    assert state.add_job(db, _sample())
    assert not state.add_job(db, _sample())  # same URL -> no insert


def test_job_id_is_deterministic() -> None:
    assert state.job_id_from_url("x") == state.job_id_from_url("x")


def test_update_and_get_preserves_json_fields(db: Path) -> None:
    state.add_job(db, _sample())
    jid = state.job_id_from_url(_sample()["url"])
    state.update_job(
        db, jid,
        status="scored",
        score=88,
        score_breakdown={"stack": 28, "role_fit": 25, "location": 18, "quality": 10, "visa": 7},
    )
    job = state.get_job(db, jid)
    assert job is not None
    assert job["score"] == 88
    assert job["status"] == "scored"
    assert job["score_breakdown"]["stack"] == 28


def test_invalid_status_rejected(db: Path) -> None:
    state.add_job(db, _sample())
    jid = state.job_id_from_url(_sample()["url"])
    with pytest.raises(ValueError):
        state.update_job(db, jid, status="bogus")


def test_get_jobs_at_stage_filters_status_and_score(db: Path) -> None:
    state.add_job(db, _sample("https://a.com/1"))
    state.add_job(db, _sample("https://a.com/2"))
    j1 = state.job_id_from_url("https://a.com/1")
    j2 = state.job_id_from_url("https://a.com/2")
    state.update_job(db, j1, status="scored", score=90)
    state.update_job(db, j2, status="scored", score=60)

    high = state.get_jobs_at_stage(db, "scored", min_score=75)
    assert [j["score"] for j in high] == [90]

    all_scored = state.get_jobs_at_stage(db, "scored")
    assert len(all_scored) == 2


def test_count_applications_today(db: Path) -> None:
    assert state.count_applications_today(db) == 0
    state.add_job(db, _sample())
    jid = state.job_id_from_url(_sample()["url"])
    state.mark_applied(db, jid, submitted_form_snapshot={"name": "test"})
    assert state.count_applications_today(db) == 1


def test_dry_run_does_not_increment_daily_count(db: Path) -> None:
    state.add_job(db, _sample())
    jid = state.job_id_from_url(_sample()["url"])
    state.mark_applied(db, jid, dry_run=True)
    assert state.count_applications_today(db) == 0
    job = state.get_job(db, jid)
    assert job is not None
    assert job["dry_run"] == 1
    assert job["status"] == "ready"


def test_mark_failed_records_reason(db: Path) -> None:
    state.add_job(db, _sample())
    jid = state.job_id_from_url(_sample()["url"])
    state.mark_failed(db, jid, "tailor_hallucination")
    job = state.get_job(db, jid)
    assert job is not None
    assert job["status"] == "failed"
    assert job["failure_reason"] == "tailor_hallucination"


def test_bulk_add_counts_new_inserts_only(db: Path) -> None:
    jobs = [_sample(f"https://a.com/{i}") for i in range(3)]
    assert state.bulk_add_jobs(db, jobs) == 3
    assert state.bulk_add_jobs(db, jobs) == 0  # all deduped
