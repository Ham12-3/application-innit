"""Shim that exposes job-hunter scripts as a Python module tree.

The job-hunter skill ships scripts under ~/.claude/skills/job-hunter/scripts.
We insert that directory onto sys.path so its top-level modules import cleanly,
then re-export the functions applypilot-abdm actually uses.
"""

from __future__ import annotations

import sys
from functools import lru_cache
from pathlib import Path
from typing import Any

from .config import load_settings


@lru_cache(maxsize=1)
def _prepare_sys_path() -> Path:
    settings = load_settings()
    scripts_dir = settings.resolved_job_hunter_path()
    if not scripts_dir.exists():
        raise FileNotFoundError(
            f"job-hunter scripts not found at {scripts_dir}. "
            "Set JOB_HUNTER_SCRIPTS_PATH in .env if your install lives elsewhere."
        )
    p = str(scripts_dir)
    if p not in sys.path:
        sys.path.insert(0, p)
    return scripts_dir


def discover_jobs() -> Any:
    _prepare_sys_path()
    import discover_jobs as mod  # type: ignore[import-not-found]

    return mod


def score_jobs() -> Any:
    _prepare_sys_path()
    import score_jobs as mod  # type: ignore[import-not-found]

    return mod


def auto_apply() -> Any:
    _prepare_sys_path()
    import auto_apply as mod  # type: ignore[import-not-found]

    return mod


def scaffold_applications() -> Any:
    _prepare_sys_path()
    import scaffold_applications as mod  # type: ignore[import-not-found]

    return mod
