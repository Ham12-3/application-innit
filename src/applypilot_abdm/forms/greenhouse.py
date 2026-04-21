"""Greenhouse ATS form handler.

Greenhouse forms have stable selectors (#first_name, #last_name, #email, etc).
We fill them directly rather than piggybacking on job-hunter's fill_greenhouse
because we need fine-grained access to the per-field fill result for the
submitted_form_snapshot audit log.
"""

from __future__ import annotations

from pathlib import Path
from typing import TYPE_CHECKING, Any

from .base import FormHandler

if TYPE_CHECKING:
    from playwright.async_api import Page


async def _fill_text(page: Page, selector: str, value: str) -> bool:
    try:
        el = await page.query_selector(selector)
        if not el:
            return False
        await el.fill(value)
        return True
    except Exception:  # noqa: BLE001
        return False


async def _upload(page: Page, selector: str, path: Path) -> bool:
    try:
        el = await page.query_selector(selector)
        if not el:
            return False
        await el.set_input_files(str(path))
        return True
    except Exception:  # noqa: BLE001
        return False


class GreenhouseHandler(FormHandler):
    name = "greenhouse"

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

        async def fill_if(selector: str, value: str, label: str) -> None:
            if value and await _fill_text(page, selector, value):
                filled[label] = value
            elif value:
                unfilled.append(label)

        await fill_if("#first_name", personal.get("first_name", ""), "first_name")
        await fill_if("#last_name", personal.get("last_name", ""), "last_name")
        await fill_if("#email", personal.get("email", ""), "email")
        await fill_if("#phone", personal.get("phone", ""), "phone")
        await fill_if(
            "input[id*='linkedin'], input[name*='linkedin']",
            links.get("linkedin", ""),
            "linkedin",
        )
        await fill_if(
            "input[id*='website'], input[name*='website'], input[id*='portfolio']",
            links.get("portfolio", ""),
            "portfolio",
        )

        if await _upload(
            page,
            "input[type=file][name='job_application[resume]'], input[type=file][id*='resume']",
            cv_path,
        ):
            filled["resume"] = str(cv_path)
        else:
            unfilled.append("resume_upload")

        if await _upload(
            page,
            "input[type=file][name='job_application[cover_letter]'], "
            "input[type=file][id*='cover']",
            cover_letter_path,
        ):
            filled["cover_letter"] = str(cover_letter_path)

        # Record the audit trail on the handler instance for the orchestrator.
        self.last_filled = filled  # type: ignore[attr-defined]
        return unfilled
