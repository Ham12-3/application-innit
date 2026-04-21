"""Ashby ATS form handler.

Ashby forms (jobs.ashbyhq.com) are React-driven. Labels are the reliable anchor:
find the <label> by visible text, then locate its associated input via for= or
nearest sibling.
"""

from __future__ import annotations

from pathlib import Path
from typing import TYPE_CHECKING, Any

from .base import FormHandler

if TYPE_CHECKING:
    from playwright.async_api import Page


async def _fill_by_label(page: Page, label_regex: str, value: str) -> bool:
    """Find input associated with a label matching label_regex (case-insensitive)."""
    try:
        locator = page.get_by_label(label_regex, exact=False)
        if await locator.count() == 0:
            return False
        await locator.first.fill(value)
        return True
    except Exception:  # noqa: BLE001
        return False


async def _upload_by_label(page: Page, label_regex: str, path: Path) -> bool:
    try:
        locator = page.get_by_label(label_regex, exact=False)
        if await locator.count() == 0:
            return False
        await locator.first.set_input_files(str(path))
        return True
    except Exception:  # noqa: BLE001
        return False


class AshbyHandler(FormHandler):
    name = "ashby"

    async def fill(
        self,
        page: Page,
        profile: dict[str, Any],
        cv_path: Path,
        cover_letter_path: Path,
        jd_text: str,
    ) -> list[str]:
        personal = profile.get("personal", {})
        links = profile.get("links", {})

        filled: dict[str, str] = {}
        unfilled: list[str] = []

        full_name = personal.get("full_name") or f"{personal.get('first_name','')} {personal.get('last_name','')}".strip()

        async def fill_if(label: str, value: str, key: str) -> None:
            if value and await _fill_by_label(page, label, value):
                filled[key] = value
            elif value:
                unfilled.append(key)

        await fill_if("Name", full_name, "name")
        await fill_if("Email", personal.get("email", ""), "email")
        await fill_if("Phone", personal.get("phone", ""), "phone")
        await fill_if("LinkedIn", links.get("linkedin", ""), "linkedin")
        await fill_if("GitHub", links.get("github", ""), "github")
        await fill_if("Website", links.get("portfolio", ""), "portfolio")
        await fill_if("Portfolio", links.get("portfolio", ""), "portfolio_alt")
        await fill_if("Location", f"{personal.get('city','')}, {personal.get('country','')}", "location")

        if await _upload_by_label(page, "Resume", cv_path):
            filled["resume"] = str(cv_path)
        elif await _upload_by_label(page, "CV", cv_path):
            filled["resume"] = str(cv_path)
        else:
            unfilled.append("resume_upload")

        await _upload_by_label(page, "Cover", cover_letter_path)

        self.last_filled = filled  # type: ignore[attr-defined]
        return unfilled
