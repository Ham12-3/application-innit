"""Lever ATS form handler.

Lever posting URLs look like jobs.lever.co/<company>/<id>. The apply form uses
stable selectors: input[name=name], input[name=email], input[name=phone],
input[name=resume] (file).
"""

from __future__ import annotations

from pathlib import Path
from typing import TYPE_CHECKING, Any

from .base import FormHandler

if TYPE_CHECKING:
    from playwright.async_api import Page


async def _fill(page: Page, selector: str, value: str) -> bool:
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


class LeverHandler(FormHandler):
    name = "lever"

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

        async def fill_if(selector: str, value: str, label: str) -> None:
            if value and await _fill(page, selector, value):
                filled[label] = value
            elif value:
                unfilled.append(label)

        await fill_if("input[name=name]", full_name, "name")
        await fill_if("input[name=email]", personal.get("email", ""), "email")
        await fill_if("input[name=phone]", personal.get("phone", ""), "phone")
        await fill_if(
            "input[name*='urls[LinkedIn]'], input[name*='linkedin']",
            links.get("linkedin", ""),
            "linkedin",
        )
        await fill_if(
            "input[name*='urls[GitHub]'], input[name*='github']",
            links.get("github", ""),
            "github",
        )
        await fill_if(
            "input[name*='urls[Portfolio]'], input[name*='website']",
            links.get("portfolio", ""),
            "portfolio",
        )

        if await _upload(page, "input[type=file][name=resume]", cv_path):
            filled["resume"] = str(cv_path)
        else:
            unfilled.append("resume_upload")

        self.last_filled = filled  # type: ignore[attr-defined]
        return unfilled
