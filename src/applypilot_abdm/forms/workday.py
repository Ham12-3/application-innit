"""Workday: detect and skip.

Workday flows are blocked by login walls, multi-step journeys, and anti-bot
protection. The orchestrator logs the skip reason and leaves the job in
status='ready' so it can be applied to manually.
"""

from __future__ import annotations

from pathlib import Path
from typing import TYPE_CHECKING, Any

from .base import FormHandler

if TYPE_CHECKING:
    from playwright.async_api import Page


class WorkdayHandler(FormHandler):
    name = "workday"

    async def fill(
        self,
        page: Page,
        profile: dict[str, Any],
        cv_path: Path,
        cover_letter_path: Path,
        jd_text: str,
    ) -> list[str]:
        # Surface a sentinel so the orchestrator knows to skip.
        return ["__workday_manual_only__"]

    async def submit(self, page: Page) -> None:
        raise RuntimeError("Workday auto-submit is disabled. Apply manually.")
