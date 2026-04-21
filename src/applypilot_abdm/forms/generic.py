"""Generic LLM-driven form handler.

Two-pass loop:
    1. Extract the form's visible fields via Playwright.
    2. Ask Claude to map each field to a value (or skip/upload).
    3. Execute the plan.
    4. Screenshot, then ask Claude if any required fields are still empty.
    5. Fill missed fields.

If after 2 retries there are still required fields empty, return them so the
orchestrator escalates to assist-mode review. Never auto-submit from generic.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import TYPE_CHECKING, Any

from rich.console import Console

from ..llm import complete
from .base import FormHandler

if TYPE_CHECKING:
    from playwright.async_api import Page

console = Console()

PLAN_SYSTEM = """You are filling a job application form. Below is the form structure (a JSON \
list of fields with label, type, selector, and required flag).

For each field, return an action in JSON:
- {"selector": "...", "action": "fill", "value": "..."} for text/textarea
- {"selector": "...", "action": "select", "value": "option text"} for dropdown
- {"selector": "...", "action": "check"} for checkbox/radio (only when required or clearly matching)
- {"selector": "...", "action": "upload", "path": "cv" | "cover_letter"} for file inputs
- {"selector": "...", "action": "skip", "reason": "..."} if unsure or not applicable

Never invent data not in the profile. Output a strict JSON array only. No preamble, \
no markdown fences, no emdashes."""


async def _extract_fields(page: Page) -> list[dict[str, Any]]:
    script = """
    () => {
        const fields = [];
        const labels = {};
        document.querySelectorAll('label[for]').forEach(l => {
            labels[l.getAttribute('for')] = l.innerText.trim();
        });
        document.querySelectorAll('input, textarea, select').forEach(el => {
            if (el.type === 'hidden' || el.disabled || el.readOnly) return;
            const id = el.id || '';
            const label = labels[id] ||
                (el.closest('label') && el.closest('label').innerText.trim()) ||
                el.getAttribute('aria-label') || el.name || id || '';
            fields.push({
                tag: el.tagName.toLowerCase(),
                type: el.type || '',
                name: el.name || '',
                id: el.id || '',
                label: label.slice(0, 200),
                required: el.required || el.getAttribute('aria-required') === 'true',
                options: el.tagName.toLowerCase() === 'select'
                    ? [...el.options].map(o => o.text)
                    : undefined,
            });
        });
        return fields;
    }
    """
    result = await page.evaluate(script)
    return list(result or [])


def _selector_for(field: dict[str, Any]) -> str:
    if field.get("id"):
        return f"#{field['id']}"
    if field.get("name"):
        return f"{field['tag']}[name='{field['name']}']"
    return field["tag"]


def _plan(fields: list[dict[str, Any]], profile: dict[str, Any]) -> list[dict[str, Any]]:
    fields_json = json.dumps(fields, indent=2)
    profile_json = json.dumps(profile, indent=2)
    user = f"PROFILE:\n```json\n{profile_json}\n```\n\nFIELDS:\n```json\n{fields_json}\n```"
    raw = complete(PLAN_SYSTEM, user, max_tokens=2000, emdash_guard=False)
    try:
        # Strip any accidental fences just in case.
        cleaned = raw.strip()
        if cleaned.startswith("```"):
            cleaned = cleaned.split("```", 2)[1]
            if cleaned.startswith("json"):
                cleaned = cleaned[4:]
            cleaned = cleaned.strip().rstrip("`").strip()
        return json.loads(cleaned)
    except (ValueError, IndexError) as e:
        console.print(f"[red]Plan parse failed:[/] {e}")
        return []


async def _execute(
    page: Page,
    plan: list[dict[str, Any]],
    cv_path: Path,
    cover_letter_path: Path,
) -> dict[str, str]:
    executed: dict[str, str] = {}
    for action in plan:
        sel = action.get("selector")
        act = action.get("action")
        if not sel or not act:
            continue
        try:
            if act == "fill":
                await page.fill(sel, str(action.get("value", "")))
                executed[sel] = f"fill:{action.get('value', '')}"
            elif act == "select":
                await page.select_option(sel, label=str(action.get("value", "")))
                executed[sel] = f"select:{action.get('value', '')}"
            elif act == "check":
                await page.check(sel)
                executed[sel] = "check"
            elif act == "upload":
                target = cv_path if action.get("path") == "cv" else cover_letter_path
                await page.set_input_files(sel, str(target))
                executed[sel] = f"upload:{target.name}"
        except Exception as e:  # noqa: BLE001
            console.print(f"[yellow]generic action failed:[/] {sel} {act}: {e}")
    return executed


class GenericHandler(FormHandler):
    name = "generic"

    async def fill(
        self,
        page: Page,
        profile: dict[str, Any],
        cv_path: Path,
        cover_letter_path: Path,
        jd_text: str,
    ) -> list[str]:
        filled_all: dict[str, str] = {}
        missing = await self.verify_required_fields(page)

        for attempt in range(2):
            fields = await _extract_fields(page)
            if attempt > 0:
                # Narrow scope to required + unfilled.
                fields = [f for f in fields if f.get("required")]
            if not fields:
                break

            plan = _plan(fields, profile)
            executed = await _execute(page, plan, cv_path, cover_letter_path)
            filled_all.update(executed)

            missing = await self.verify_required_fields(page)
            if not missing:
                break

        self.last_filled = filled_all  # type: ignore[attr-defined]
        return missing

    async def submit(self, page: Page) -> None:
        # Generic handler never auto-submits; orchestrator escalates.
        raise RuntimeError("Generic handler requires assist-mode review before submit.")
