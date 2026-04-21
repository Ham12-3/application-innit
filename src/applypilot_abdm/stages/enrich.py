"""Stage 2: Enrich each discovered job with full JD text.

Three-tier cascade per URL:
    1. JSON-LD `<script type="application/ld+json">` with @type=JobPosting
    2. ATS-specific CSS selectors (Greenhouse / Lever / Ashby / Workday)
    3. LLM fallback: clean HTML and ask Claude for the JD text only.

On success, writes `jd_text` + status='enriched'. Jobs already holding a jd_text
are skipped.
"""

from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from pathlib import Path

import httpx
from bs4 import BeautifulSoup
from rich.console import Console

from .. import state

console = Console()

ATS_SELECTORS: dict[str, list[str]] = {
    "greenhouse": ["#content", ".section-wrapper .content", ".opening .content"],
    "lever": [".posting-page .section-wrapper", ".posting-content", ".section.page-centered"],
    "ashby": ["._description_1u2vd_211", ".ashby-job-posting-content", "[class*='description']"],
    "workday": ["[data-automation-id='jobPostingDescription']"],
    "smartrecruiters": ["#st-jobDescription", ".job-sections"],
}

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _fetch_html(url: str) -> str | None:
    try:
        with httpx.Client(follow_redirects=True, timeout=15.0, headers={"User-Agent": UA}) as c:
            r = c.get(url)
            r.raise_for_status()
            return r.text
    except (httpx.HTTPError, httpx.TimeoutException) as e:
        console.print(f"  [red]fetch failed[/] {url}: {e}")
        return None


def _extract_json_ld(soup: BeautifulSoup) -> str | None:
    for tag in soup.find_all("script", type="application/ld+json"):
        try:
            data = json.loads(tag.string or "")
        except (ValueError, TypeError):
            continue
        candidates = data if isinstance(data, list) else [data]
        for c in candidates:
            if isinstance(c, dict) and c.get("@type") == "JobPosting":
                desc = c.get("description")
                if desc:
                    return _strip_html(desc)
    return None


def _extract_from_ats(soup: BeautifulSoup, ats: str) -> str | None:
    selectors = ATS_SELECTORS.get(ats, [])
    for sel in selectors:
        el = soup.select_one(sel)
        if el:
            text = el.get_text(separator="\n", strip=True)
            if len(text) > 200:  # avoid header fragments
                return text
    return None


def _strip_html(fragment: str) -> str:
    return BeautifulSoup(fragment, "lxml").get_text(separator="\n", strip=True)


def _llm_fallback(html: str) -> str | None:
    """Last resort: ask Claude to pull the JD out of cleaned HTML."""
    from ..llm import complete

    cleaned = _strip_html(html)[:20000]
    try:
        text = complete(
            system="You extract job descriptions from noisy web pages. Output only the "
            "job description text itself: role summary, responsibilities, "
            "requirements, benefits. No preamble. No markdown fences. No emdashes.",
            user=f"Page text:\n\n{cleaned}\n\nReturn only the job description.",
            max_tokens=2000,
        )
    except Exception as e:  # noqa: BLE001
        console.print(f"  [red]LLM fallback failed:[/] {e}")
        return None
    return text.strip() or None


def _clean(text: str) -> str:
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def _enrich_one(url: str, ats: str) -> str | None:
    html = _fetch_html(url)
    if not html:
        return None
    soup = BeautifulSoup(html, "lxml")

    jd = _extract_json_ld(soup)
    if jd and len(jd) > 200:
        return _clean(jd)

    jd = _extract_from_ats(soup, ats)
    if jd:
        return _clean(jd)

    jd = _llm_fallback(html)
    return _clean(jd) if jd else None


def run(db_path: Path, *, use_llm: bool = True) -> dict[str, int]:
    jobs = state.get_jobs_at_stage(db_path, "discovered")
    if not jobs:
        console.print("[yellow]No discovered jobs to enrich.[/]")
        return {"enriched": 0, "failed": 0}

    enriched = 0
    failed = 0
    for job in jobs:
        if job.get("jd_text"):
            state.update_job(db_path, job["id"], status="enriched", enriched_at=_now())
            enriched += 1
            continue

        jd = _enrich_one(job["url"], job.get("ats_type") or "unknown")
        if jd:
            state.update_job(
                db_path,
                job["id"],
                jd_text=jd,
                status="enriched",
                enriched_at=_now(),
            )
            enriched += 1
        else:
            state.mark_failed(db_path, job["id"], "enrich_failed")
            failed += 1

    console.print(f"[green]Enriched[/] {enriched} jobs, {failed} failed.")
    return {"enriched": enriched, "failed": failed}
