"""Stage 5: generate a cover letter per tailored job.

Emdash guard is enforced by llm.complete(). Every factual claim must map to
resume_facts.json (validated post-hoc with the same checker the tailor stage uses).
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

from rich.console import Console

from .. import state
from ..config import load_settings
from ..documents.cover_renderer import render_both
from ..llm import EmdashDetected, complete

console = Console()

SYSTEM_PROMPT = """Write a cover letter for Abdulhamid Sonaike applying to this role.

Structure:
- Opening (1-2 sentences): reference something specific about the company or role. \
No generic praise.
- Bridge (2-3 sentences): connect the role to Abdulhamid's relevant experience from \
RESUME_FACTS.
- Proof (2-3 sentences): drop 2-3 specific quantified results from RESUME_FACTS that \
matter for this role. Do not use all of them, pick the most relevant.
- Close (1-2 sentences): why this company specifically, clear interest.

Rules:
- NEVER use emdashes. Use commas or full stops.
- Well-spaced formatting, blank line between paragraphs.
- Around 250-350 words total.
- Confident but not arrogant. Conversational, not corporate.
- No "Dear Hiring Manager" fluff unless the company is clearly formal.
- Sign off with "Abdulhamid Sonaike".
- Every factual claim must map to RESUME_FACTS.

Output: the cover letter body only. No preamble, no headers, no markdown fences."""


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _generate(resume_facts: dict, company: str, role: str, jd_text: str) -> str | None:
    facts_json = json.dumps(resume_facts, indent=2, ensure_ascii=False)
    user = (
        f"RESUME_FACTS:\n```json\n{facts_json}\n```\n\n"
        f"COMPANY: {company}\nROLE: {role}\n\n"
        f"JOB_DESCRIPTION:\n{jd_text[:6000]}\n\n"
        "Write the cover letter."
    )
    try:
        return complete(SYSTEM_PROMPT, user, max_tokens=900)
    except EmdashDetected:
        return None


def run(db_path: Path) -> dict[str, int]:
    settings = load_settings()
    out_dir = settings.resolved_output_dir()
    resume_facts = json.loads(Path("resume_facts.json").read_text(encoding="utf-8"))

    candidates = state.get_jobs_at_stage(db_path, "tailored")
    if not candidates:
        console.print("[yellow]No tailored jobs to cover.[/]")
        return {"covered": 0, "failed": 0}

    covered = 0
    failed = 0
    for job in candidates:
        jd = job.get("jd_text") or ""
        console.print(f"[cyan]cover[/] {job['company']} / {job['role']}")
        text = _generate(resume_facts, job["company"], job["role"], jd)
        if not text:
            state.mark_failed(db_path, job["id"], "emdash_detected")
            failed += 1
            continue

        cv_path = Path(job["cv_path"]) if job.get("cv_path") else None
        folder = cv_path.parent if cv_path else out_dir
        (folder / "cover_letter.txt").write_text(text, encoding="utf-8")
        _docx, pdf = render_both(text, folder, basename="cover_letter")

        state.update_job(
            db_path,
            job["id"],
            status="ready",
            cover_written_at=_now(),
            cover_letter_path=str(pdf),
        )
        covered += 1

    console.print(f"[green]Covered {covered}, failed {failed}.[/]")
    return {"covered": covered, "failed": failed}
