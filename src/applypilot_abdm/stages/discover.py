"""Stage 1: Discover jobs from Greenhouse/Lever/Ashby/Workday/SmartRecruiters via job-hunter.

Reads `searches.yaml` for which ATS targets to hit, falls back to the job-hunter
default target list when empty, calls `discover_jobs.discover(targets)`, and inserts
each relevant job into state.db with status='discovered' (deduped by URL).
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import yaml
from rich.console import Console

from .. import state
from ..job_hunter_bridge import discover_jobs

console = Console()


def _load_targets(searches_yaml: Path) -> list[tuple[str, str, dict[str, Any]]]:
    """Read searches.yaml and build a list of (slug, ats, extra) tuples.

    Falls back to the job-hunter default targets if no boards are configured.
    Also merges in any `extra_targets` declared in searches.yaml (UK companies).
    """
    mod = discover_jobs()
    if not searches_yaml.exists():
        return list(mod.DEFAULT_TARGETS)

    data = yaml.safe_load(searches_yaml.read_text(encoding="utf-8")) or {}
    boards = set()
    for search in data.get("searches", []) or []:
        for board in search.get("boards", []) or []:
            boards.add(board.lower())

    defaults = list(mod.DEFAULT_TARGETS)
    if boards:
        defaults = [t for t in defaults if t[1] in boards]

    extras: list[tuple[str, str, dict[str, Any]]] = []
    for item in data.get("extra_targets", []) or []:
        if isinstance(item, list) and len(item) >= 2:
            slug = str(item[0])
            ats = str(item[1]).lower()
            extra = item[2] if len(item) > 2 and isinstance(item[2], dict) else {}
            extras.append((slug, ats, extra))

    seen = {(t[0], t[1]) for t in defaults}
    for t in extras:
        if (t[0], t[1]) not in seen:
            defaults.append(t)
            seen.add((t[0], t[1]))
    return defaults


def _normalise_job(raw: dict[str, Any]) -> dict[str, Any]:
    """Map job-hunter's raw shape to our state.db column names."""
    return {
        "url": raw["url"],
        "company": raw.get("company") or "",
        "role": raw.get("title") or "",
        "location": raw.get("location") or "",
        "ats_type": raw.get("ats") or "unknown",
    }


def run(db_path: Path, searches_yaml: Path) -> dict[str, int]:
    """Execute discovery. Returns {'fetched': n, 'inserted': n}."""
    mod = discover_jobs()
    targets = _load_targets(searches_yaml)
    console.print(f"[cyan]Discovering[/] across {len(targets)} targets...")

    raw_jobs: list[dict[str, Any]] = mod.discover(targets)
    normalised = [_normalise_job(j) for j in raw_jobs if j.get("url")]
    inserted = state.bulk_add_jobs(db_path, normalised)

    console.print(
        f"[green]Discovery complete:[/] {len(raw_jobs)} relevant, {inserted} new in state.db"
    )
    return {"fetched": len(raw_jobs), "inserted": inserted}
