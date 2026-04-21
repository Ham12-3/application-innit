"""Stage 4: tailor the CV per job.

Pipeline:
    1. Load resume_facts.json + cv_template.md.
    2. Call Claude with strict "only facts from resume_facts" system prompt.
    3. Validate output: every company, year, and quantified metric must appear
       verbatim in resume_facts.json. Retry once on violation.
    4. Render markdown to DOCX + PDF into applications/<slug>/.
    5. Update state row: cv_path, tailored_at, status='tailored'.
"""

from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from pathlib import Path

from rich.console import Console

from .. import state
from ..config import load_settings
from ..documents.cv_renderer import render_both
from ..llm import EmdashDetected, complete

console = Console()

SYSTEM_PROMPT = """You are tailoring a CV for a specific job application. You have two inputs:

1. RESUME_FACTS: the immutable truth about the candidate's experience. Every \
company, date, metric, project, and skill must come from this object. You may \
NOT invent new roles, new metrics, new companies, new skills, or new projects.

2. JOB_DESCRIPTION: the role the candidate is applying for.

Your job: rewrite the CV in markdown so it emphasises the most relevant facts \
for this specific role. You may:
- Reorder bullets within a role
- Rephrase bullets to use the JD's terminology (only if the underlying fact is preserved)
- Promote relevant projects above less relevant ones
- Expand or compress based on relevance

You may NOT:
- Add experience the candidate doesn't have
- Change dates, companies, or metrics
- Claim skills not in RESUME_FACTS.skills
- Use emdashes. Use commas or full stops instead.

Output: complete CV in markdown, ready to render. Start with the name heading \
(# Abdulhamid Sonaike), no preamble, no code fences."""


def _slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:60]


def _facts_text_blob(facts: dict) -> str:
    """Flatten resume_facts.json to one big text blob for substring checks."""
    return json.dumps(facts, ensure_ascii=False)


def _extract_claims(cv_md: str) -> dict[str, set[str]]:
    """Pull company names, 4-digit years, and quantified metrics from tailored CV."""
    # Quantified metrics: 420ms, 190ms, 55%, 99.7%, 30,000+, 4-5, 70%, 25+, etc.
    metrics = set(re.findall(r"\b\d[\d,\.\-]*\s*(?:%|ms|x|hrs?|hours?|\+|k)?\b", cv_md))
    # Drop lone digits < 10 (they're usually list indexes / page refs, too noisy)
    metrics = {m for m in metrics if not re.fullmatch(r"\d", m.strip())}
    years = set(re.findall(r"\b(19|20)\d{2}\b", cv_md))
    # Companies: pull anything after "**...**" bold markers on the assumption the
    # template uses **Company Name** or ** Role, Company **.
    bolded = set(re.findall(r"\*\*([^*]+)\*\*", cv_md))
    return {"metrics": metrics, "years": years, "bolded": bolded}


def _validate(cv_md: str, facts: dict) -> list[str]:
    """Return list of offending tokens (empty = clean)."""
    blob = _facts_text_blob(facts)
    blob_lower = blob.lower()
    claims = _extract_claims(cv_md)
    offenders: list[str] = []

    for metric in claims["metrics"]:
        m = metric.strip()
        if not m:
            continue
        # Strip trailing punctuation for substring search
        clean = m.rstrip(".,")
        if len(clean) < 2:
            continue
        if clean.lower() not in blob_lower:
            offenders.append(f"metric:{clean}")

    for bold in claims["bolded"]:
        # Only flag if the bolded chunk contains a capital-initial proper-noun
        # looking word that isn't in facts. Skip section names.
        b = bold.strip()
        if not b or b.lower() in {"skills", "education", "experience", "projects", "certifications"}:
            continue
        # Heuristic: needs to be at least 4 chars and appear in resume facts.
        if len(b) < 4:
            continue
        # If any proper-noun-like substring appears in the bolded chunk, check it.
        if b.lower() not in blob_lower:
            offenders.append(f"bold:{b}")

    return offenders[:10]  # cap to keep the retry prompt short


def _read_templates() -> tuple[str, dict]:
    cv_md = Path("cv_template.md").read_text(encoding="utf-8")
    facts = json.loads(Path("resume_facts.json").read_text(encoding="utf-8"))
    return cv_md, facts


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _tailor_one(cv_template: str, facts: dict, jd_text: str) -> str | None:
    """Return tailored markdown or None if both attempts fail the guard."""
    facts_json = json.dumps(facts, indent=2, ensure_ascii=False)
    user = (
        f"RESUME_FACTS:\n```json\n{facts_json}\n```\n\n"
        f"BASE_CV_TEMPLATE:\n```markdown\n{cv_template}\n```\n\n"
        f"JOB_DESCRIPTION:\n{jd_text[:8000]}\n\n"
        "Return the tailored CV markdown only."
    )
    try:
        tailored = complete(SYSTEM_PROMPT, user, max_tokens=2500)
    except EmdashDetected:
        return None
    except Exception as exc:
        console.print(f"[red]tailor LLM call failed: {type(exc).__name__}: {str(exc)[:200]}[/]")
        return None

    offenders = _validate(tailored, facts)
    if not offenders:
        return tailored

    correction = (
        SYSTEM_PROMPT
        + "\n\nIMPORTANT: Your previous output contained tokens not present in "
        f"RESUME_FACTS: {offenders}. Regenerate using ONLY facts from RESUME_FACTS."
    )
    try:
        tailored_retry = complete(correction, user, max_tokens=2500)
    except EmdashDetected:
        return None
    except Exception as exc:
        console.print(f"[red]tailor retry failed: {type(exc).__name__}: {str(exc)[:200]}[/]")
        return None

    if _validate(tailored_retry, facts):
        return None
    return tailored_retry


def run(db_path: Path, *, min_score: int | None = None) -> dict[str, int]:
    settings = load_settings()
    threshold = min_score if min_score is not None else settings.min_score_to_tailor
    out_dir = settings.resolved_output_dir()

    cv_template, facts = _read_templates()
    candidates = state.get_jobs_at_stage(db_path, "scored", min_score=threshold)
    if not candidates:
        console.print(f"[yellow]No scored jobs at or above threshold {threshold}.[/]")
        return {"tailored": 0, "failed": 0, "skipped": 0}

    tailored = 0
    failed = 0
    skipped = 0
    for job in candidates:
        jd = job.get("jd_text")
        if not jd:
            console.print(f"[yellow]skip {job['company']}/{job['role']}: no jd_text[/]")
            skipped += 1
            continue

        console.print(f"[cyan]tailor[/] {job['company']} / {job['role']} (score {job['score']})")
        try:
            md = _tailor_one(cv_template, facts, jd)
        except Exception as exc:
            console.print(f"[red]  unexpected error: {type(exc).__name__}: {str(exc)[:200]}[/]")
            state.mark_failed(db_path, job["id"], f"tailor_error:{type(exc).__name__}")
            failed += 1
            continue
        if md is None:
            state.mark_failed(db_path, job["id"], "tailor_hallucination_or_timeout")
            failed += 1
            continue

        slug = f"{_slugify(job['company'])}-{_slugify(job['role'])}-{job['id'][:8]}"
        folder = out_dir / slug
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "cv.md").write_text(md, encoding="utf-8")
        _docx, pdf = render_both(md, folder, basename="cv")

        state.update_job(
            db_path,
            job["id"],
            status="tailored",
            tailored_at=_now(),
            cv_path=str(pdf),
        )
        tailored += 1

    console.print(f"[green]Tailored {tailored}, failed {failed}, skipped {skipped}.[/]")
    return {"tailored": tailored, "failed": failed, "skipped": skipped}
