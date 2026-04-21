"""Typer CLI entrypoint for applypilot-abdm."""

from __future__ import annotations

from pathlib import Path

import typer
from rich.console import Console

from . import state
from .config import load_settings

app = typer.Typer(no_args_is_help=True, add_completion=False)
console = Console()


@app.command()
def init() -> None:
    """Initialise state DB + config directories. Idempotent."""
    settings = load_settings()
    db = settings.resolved_db_path()
    state.init_db(db)
    out = settings.resolved_output_dir()
    out.mkdir(parents=True, exist_ok=True)
    console.print(f"[green]DB ready:[/] {db}")
    console.print(f"[green]Output dir:[/] {out}")

    import shutil
    if shutil.which("claude"):
        console.print("[green]claude CLI detected[/] — LLM stages will use it (no API key needed).")
    else:
        console.print(
            "[red]claude CLI not on PATH.[/] Install Claude Code or set ANTHROPIC_API_KEY in .env."
        )


@app.command()
def run(
    stage: str | None = typer.Option(None, help="One of: discover, enrich, score, tailor, cover"),
    min_score: int | None = typer.Option(None, help="Override MIN_SCORE_TO_TAILOR for this run."),
) -> None:
    """Run stages 1-5 (or a single stage)."""
    settings = load_settings()
    db = settings.resolved_db_path()
    state.init_db(db)

    searches_yaml = Path("searches.yaml").resolve()
    threshold = min_score if min_score is not None else settings.min_score_to_tailor

    stages = [stage] if stage else ["discover", "enrich", "score", "tailor", "cover"]
    for s in stages:
        if s == "discover":
            from .stages import discover

            discover.run(db, searches_yaml)
        elif s == "enrich":
            from .stages import enrich

            enrich.run(db)
        elif s == "score":
            from .stages import score as score_stage

            score_stage.run(db)
        elif s == "tailor":
            from .stages import tailor

            tailor.run(db, min_score=threshold)
        elif s == "cover":
            from .stages import cover_letter

            cover_letter.run(db)
        else:
            console.print(f"[red]Unknown stage: {s}[/]")
            raise typer.Exit(code=2)


@app.command()
def apply(
    auto: bool = typer.Option(False, help="Submit without human review. First use requires ack."),
    dry_run: bool = typer.Option(False, "--dry-run", help="Fill forms but stop before submit."),
    max: int | None = typer.Option(None, help="Override daily application limit for this run."),
    job_id: str | None = typer.Option(None, help="Apply only to this job id."),
) -> None:
    """Stage 6. Fill and optionally submit job application forms."""
    from .stages import apply as apply_stage

    apply_stage.run(auto=auto, dry_run=dry_run, max_applications=max, job_id=job_id)


@app.command()
def status() -> None:
    """Show pipeline state summary."""
    from rich.table import Table

    settings = load_settings()
    db = settings.resolved_db_path()
    if not db.exists():
        console.print("[yellow]DB not initialised. Run `applypilot-abdm init`.[/]")
        raise typer.Exit(code=0)

    jobs = state.all_jobs(db)
    counts: dict[str, int] = {}
    score_buckets = {"<50": 0, "50-64": 0, "65-79": 0, "80+": 0, "none": 0}
    for j in jobs:
        counts[j["status"]] = counts.get(j["status"], 0) + 1
        s = j.get("score")
        if s is None:
            score_buckets["none"] += 1
        elif s < 50:
            score_buckets["<50"] += 1
        elif s < 65:
            score_buckets["50-64"] += 1
        elif s < 80:
            score_buckets["65-79"] += 1
        else:
            score_buckets["80+"] += 1

    t1 = Table(title=f"Pipeline: {len(jobs)} total jobs")
    t1.add_column("Status")
    t1.add_column("Count", justify="right")
    for st in ["discovered", "enriched", "scored", "tailored", "ready", "applied", "failed", "skipped"]:
        t1.add_row(st, str(counts.get(st, 0)))
    console.print(t1)

    t2 = Table(title="Score distribution")
    t2.add_column("Bucket")
    t2.add_column("Count", justify="right")
    for k in ["80+", "65-79", "50-64", "<50", "none"]:
        t2.add_row(k, str(score_buckets[k]))
    console.print(t2)

    today = state.count_applications_today(db)
    console.print(f"[cyan]Applied today:[/] {today} / {settings.daily_application_limit}")


@app.command()
def dashboard(port: int = typer.Option(8000, help="Bound to 127.0.0.1 only.")) -> None:
    """Launch the FastAPI dashboard."""
    from .dashboard import serve

    console.print(f"[green]Dashboard starting[/] at http://127.0.0.1:{port}/")
    serve(port=port)


@app.command("reset-failed")
def reset_failed() -> None:
    """Reset failed jobs back to their last valid stage for retry."""
    settings = load_settings()
    db = settings.resolved_db_path()
    failed = state.get_jobs_at_stage(db, "failed")
    reset = 0
    for j in failed:
        if j.get("cover_letter_path"):
            state.update_job(db, j["id"], status="ready", failure_reason=None)
        elif j.get("cv_path"):
            state.update_job(db, j["id"], status="tailored", failure_reason=None)
        elif j.get("score") is not None:
            state.update_job(db, j["id"], status="scored", failure_reason=None)
        elif j.get("jd_text"):
            state.update_job(db, j["id"], status="enriched", failure_reason=None)
        else:
            state.update_job(db, j["id"], status="discovered", failure_reason=None)
        reset += 1
    console.print(f"[green]Reset {reset} failed jobs.[/]")


if __name__ == "__main__":
    app()
