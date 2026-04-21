"""Stage 3: Score each enriched job via job-hunter's rule-based score_job()."""

from __future__ import annotations

from pathlib import Path

from rich.console import Console

from .. import state
from ..job_hunter_bridge import score_jobs

console = Console()


def run(db_path: Path) -> int:
    """Score every job in status 'enriched' or 'discovered'. Returns count scored."""
    mod = score_jobs()

    # Score everything not yet scored. Some paths skip enrich (e.g. Greenhouse
    # returns the JD inline), so 'discovered' rows are scorable too.
    candidates: list[dict] = []
    for status_stage in ("discovered", "enriched"):
        candidates.extend(state.get_jobs_at_stage(db_path, status_stage))

    if not candidates:
        console.print("[yellow]No jobs to score.[/]")
        return 0

    scored_count = 0
    for job in candidates:
        raw = {
            "company": job["company"],
            "title": job["role"],
            "location": job.get("location") or "",
            "ats": job.get("ats_type") or "",
            "departments": [],
        }
        result = mod.score_job(raw)
        state.update_job(
            db_path,
            job["id"],
            status="scored",
            scored_at=_now(),
            score=int(result["score"]),
            score_breakdown=result["score_breakdown"],
        )
        scored_count += 1

    console.print(f"[green]Scored {scored_count} jobs.[/]")
    return scored_count


def _now() -> str:
    from datetime import datetime, timezone

    return datetime.now(timezone.utc).isoformat(timespec="seconds")
