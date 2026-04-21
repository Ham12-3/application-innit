"""Stage 6: orchestrate Playwright-based form fill in assist or auto mode.

- Assist mode (default): headful Chromium, fills form, blocks on terminal prompt.
- Auto mode (--auto): headless, submits directly. First use requires typing
  'I UNDERSTAND' (ack stored in ~/.applypilot-abdm/auto_mode_acknowledged).
- Dry-run mode: fills but never submits.

Workday URLs are detected and skipped.
"""

from __future__ import annotations

import asyncio
import json
import re
from pathlib import Path
from typing import TYPE_CHECKING, Any

from rich.console import Console
from rich.prompt import Prompt

from .. import state
from ..config import load_settings
from ..forms.ashby import AshbyHandler
from ..forms.base import FormHandler
from ..forms.generic import GenericHandler
from ..forms.greenhouse import GreenhouseHandler
from ..forms.lever import LeverHandler
from ..forms.workday import WorkdayHandler

if TYPE_CHECKING:
    from playwright.async_api import Browser, BrowserContext, Page

console = Console()

ACK_FILE = Path("~/.applypilot-abdm/auto_mode_acknowledged").expanduser()


def _detect_ats(url: str) -> str:
    if "boards.greenhouse.io" in url or "greenhouse.io" in url:
        return "greenhouse"
    if "jobs.lever.co" in url or "lever.co" in url:
        return "lever"
    if "jobs.ashbyhq.com" in url or "ashbyhq.com" in url:
        return "ashby"
    if "myworkdayjobs.com" in url or "workday.com" in url:
        return "workday"
    return "unknown"


def _make_handler(ats: str) -> FormHandler:
    mapping: dict[str, type[FormHandler]] = {
        "greenhouse": GreenhouseHandler,
        "lever": LeverHandler,
        "ashby": AshbyHandler,
        "workday": WorkdayHandler,
    }
    cls = mapping.get(ats, GenericHandler)
    return cls()


def _require_auto_ack() -> None:
    if ACK_FILE.exists():
        return
    console.print(
        "[bold red]AUTO MODE ENABLED[/] — this will submit applications without review."
    )
    console.print(
        "[red]Type the phrase [bold]I UNDERSTAND[/bold] (exactly) to proceed, anything else aborts.[/]"
    )
    ans = Prompt.ask(">")
    if ans != "I UNDERSTAND":
        console.print("[yellow]Auto mode not confirmed. Exiting.[/]")
        raise SystemExit(0)
    ACK_FILE.parent.mkdir(parents=True, exist_ok=True)
    ACK_FILE.write_text("acknowledged\n", encoding="utf-8")


def _work_auth_mismatch(jd_text: str, form_html: str) -> bool:
    """Detect 'authorized to work in X' where X is not UK."""
    combined = f"{jd_text}\n{form_html}".lower()
    pattern = re.compile(r"authori[sz]ed to work in (?!united kingdom|uk|u\.k\.)", re.I)
    return bool(pattern.search(combined))


async def _load_page(context: BrowserContext, url: str) -> Page:
    page = await context.new_page()
    await page.goto(url, wait_until="domcontentloaded", timeout=30000)
    return page


async def _process_job(
    browser: Browser,
    profile: dict[str, Any],
    job: dict[str, Any],
    *,
    auto: bool,
    dry_run: bool,
    db_path: Path,
) -> str:
    """Returns a result string: applied, dry_run, skipped, failed."""
    url = job["url"]
    ats = _detect_ats(url)

    if ats == "workday":
        console.print(f"[yellow]Workday detected, skipping[/] {url}")
        state.update_job(db_path, job["id"], status="skipped", failure_reason="workday_manual_only")
        return "skipped"

    cv_path = Path(job["cv_path"]) if job.get("cv_path") else None
    cover_path = Path(job["cover_letter_path"]) if job.get("cover_letter_path") else None
    if not cv_path or not cv_path.exists():
        state.mark_failed(db_path, job["id"], "missing_cv")
        return "failed"
    if not cover_path or not cover_path.exists():
        state.mark_failed(db_path, job["id"], "missing_cover_letter")
        return "failed"

    context = await browser.new_context()
    page = await _load_page(context, url)
    try:
        form_html = await page.content()
        if _work_auth_mismatch(job.get("jd_text", ""), form_html):
            console.print(f"[red]work-auth mismatch[/] {url}")
            if auto:
                state.mark_failed(db_path, job["id"], "work_auth_mismatch")
                return "failed"
            console.print("[yellow]Assist mode: flagged, review manually.[/]")

        handler = _make_handler(ats)
        console.print(f"[cyan]Filling[/] {ats} form for {job['company']} / {job['role']}")
        unfilled = await handler.fill(page, profile, cv_path, cover_path, job.get("jd_text", ""))
        missing = await handler.verify_required_fields(page)

        snapshot = {
            "ats": ats,
            "url": url,
            "filled": getattr(handler, "last_filled", {}),
            "unfilled": unfilled,
            "missing_required": missing,
            "dry_run": dry_run,
        }

        if dry_run:
            screenshot_path = cv_path.parent / "dry_run_form.png"
            await page.screenshot(path=str(screenshot_path))
            console.print(f"[magenta]DRY RUN[/] screenshot -> {screenshot_path}")
            state.mark_applied(db_path, job["id"], submitted_form_snapshot=snapshot, dry_run=True)
            return "dry_run"

        if missing:
            console.print(f"[red]Required fields still empty:[/] {missing}")
            if auto:
                state.mark_failed(db_path, job["id"], "required_fields_unfilled")
                return "failed"

        should_submit = auto
        if not auto:
            console.print(
                f"\n[bold]Form filled for {job['company']} — {job['role']}[/]\n"
                "Review the browser window.\n"
                "  [Enter] submit    [s] skip    [q] quit apply run"
            )
            ans = Prompt.ask(">", default="")
            if ans.lower() == "q":
                raise SystemExit(0)
            if ans.lower() == "s":
                state.update_job(db_path, job["id"], status="skipped")
                return "skipped"
            should_submit = True

        if should_submit:
            try:
                await handler.submit(page)
                await page.wait_for_load_state("networkidle", timeout=15000)
            except Exception as e:  # noqa: BLE001
                console.print(f"[red]submit failed:[/] {e}")
                state.mark_failed(db_path, job["id"], f"submit_failed:{e}")
                return "failed"

            confirmation_path = cv_path.parent / "confirmation.png"
            await page.screenshot(path=str(confirmation_path))
            snapshot["confirmation_screenshot"] = str(confirmation_path)
            state.mark_applied(db_path, job["id"], submitted_form_snapshot=snapshot)
            console.print(f"[green]APPLIED[/] {job['company']} / {job['role']}")
            return "applied"
        return "skipped"
    finally:
        await context.close()


async def _run_async(
    *,
    auto: bool,
    dry_run: bool,
    max_applications: int | None,
    job_id: str | None,
) -> dict[str, int]:
    from playwright.async_api import async_playwright

    settings = load_settings()
    db = settings.resolved_db_path()
    profile = json.loads(Path("profile.json").read_text(encoding="utf-8"))
    limit = max_applications if max_applications is not None else settings.daily_application_limit

    if auto:
        _require_auto_ack()

    if job_id:
        job = state.get_job(db, job_id)
        candidates = [job] if job else []
    else:
        candidates = [
            j for j in state.get_jobs_at_stage(db, "ready")
            if (j.get("score") or 0) >= settings.min_score_to_apply
        ]

    if not candidates:
        console.print("[yellow]No jobs ready to apply.[/]")
        return {"applied": 0, "dry_run": 0, "skipped": 0, "failed": 0}

    results = {"applied": 0, "dry_run": 0, "skipped": 0, "failed": 0}
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=auto and not dry_run)
        try:
            for job in candidates:
                applied_today = state.count_applications_today(db)
                if not dry_run and applied_today >= limit:
                    console.print(
                        f"[yellow]Daily limit reached:[/] {applied_today} / {limit}. Stopping."
                    )
                    break
                outcome = await _process_job(
                    browser, profile, job,
                    auto=auto, dry_run=dry_run, db_path=db,
                )
                results[outcome] = results.get(outcome, 0) + 1
        finally:
            await browser.close()

    console.print(f"[bold green]Apply run complete:[/] {results}")
    return results


def run(
    *,
    auto: bool = False,
    dry_run: bool = False,
    max_applications: int | None = None,
    job_id: str | None = None,
) -> dict[str, int]:
    return asyncio.run(
        _run_async(auto=auto, dry_run=dry_run, max_applications=max_applications, job_id=job_id)
    )
