"""FastAPI dashboard bound to 127.0.0.1.

Single route serves an HTML table of all jobs with filter controls. Clicking
the CV or Cover cell opens the locally-generated PDF.
"""

from __future__ import annotations

from pathlib import Path

import uvicorn
from fastapi import FastAPI, Query
from fastapi.responses import FileResponse, HTMLResponse

from . import state
from .config import load_settings

app = FastAPI(title="ApplyPilot-ABDM Dashboard")


HTML = """<!doctype html>
<html><head><title>ApplyPilot-ABDM</title>
<style>
 body { font-family: -apple-system, Segoe UI, sans-serif; padding: 16px; background: #fafafa; }
 h1 { margin: 0 0 8px; }
 .meta { color: #666; margin-bottom: 16px; }
 form.filters { margin-bottom: 12px; display: flex; gap: 12px; flex-wrap: wrap; align-items: end; }
 form.filters label { display: flex; flex-direction: column; font-size: 12px; color: #444; }
 input, select, button {
     padding: 6px 8px; font-size: 13px; border: 1px solid #ccc; border-radius: 4px;
 }
 button { background: #222; color: #fff; border-color: #222; cursor: pointer; }
 table { border-collapse: collapse; width: 100%; background: #fff; font-size: 13px; }
 th, td { padding: 8px 10px; border-bottom: 1px solid #eee; text-align: left; }
 th { background: #f0f0f0; font-weight: 600; }
 tr:hover { background: #fff9ea; }
 .status { padding: 2px 6px; border-radius: 3px; font-size: 11px; font-weight: 600; }
 .s-discovered { background: #eee; }
 .s-enriched  { background: #e0e9ff; }
 .s-scored    { background: #cfe2ff; }
 .s-tailored  { background: #d1e7dd; }
 .s-ready     { background: #b8ffc3; }
 .s-applied   { background: #5cd169; color: #fff; }
 .s-failed    { background: #f5c2c7; }
 .s-skipped   { background: #fde2a9; }
 a { color: #0a64c0; text-decoration: none; }
 a:hover { text-decoration: underline; }
</style></head>
<body>
<h1>ApplyPilot-ABDM</h1>
<div class="meta">{total} jobs — applied today: {today} / {limit}</div>

<form class="filters" method="get" action="/">
  <label>Status
    <select name="status">
      <option value="">all</option>
      {status_options}
    </select>
  </label>
  <label>Min score
    <input name="min_score" type="number" value="{min_score}" min="0" max="100" step="5">
  </label>
  <button type="submit">Filter</button>
</form>

<table>
<thead><tr>
 <th>Score</th><th>Company</th><th>Role</th><th>Location</th>
 <th>ATS</th><th>Status</th><th>Applied</th><th>CV</th><th>Cover</th><th>Link</th>
</tr></thead>
<tbody>
{rows}
</tbody>
</table>
</body></html>
"""


@app.get("/", response_class=HTMLResponse)
def index(
    status: str | None = Query(default=None),
    min_score: int = Query(default=0, ge=0, le=100),
) -> HTMLResponse:
    settings = load_settings()
    db = settings.resolved_db_path()
    jobs = state.all_jobs(db)

    filtered = [
        j for j in jobs
        if (not status or j["status"] == status)
        and (j.get("score") or 0) >= min_score
    ]

    rows = []
    for j in filtered[:500]:
        score = j.get("score") or ""
        st = j.get("status", "")
        cv = (
            f'<a href="/file?path={j["cv_path"]}">PDF</a>'
            if j.get("cv_path") else "—"
        )
        cover = (
            f'<a href="/file?path={j["cover_letter_path"]}">PDF</a>'
            if j.get("cover_letter_path") else "—"
        )
        applied = (j.get("applied_at") or "")[:10]
        rows.append(
            f"<tr>"
            f"<td>{score}</td><td>{j['company']}</td>"
            f"<td>{(j['role'] or '')[:80]}</td>"
            f"<td>{(j.get('location') or '')[:40]}</td>"
            f"<td>{j.get('ats_type') or ''}</td>"
            f"<td><span class='status s-{st}'>{st}</span></td>"
            f"<td>{applied}</td>"
            f"<td>{cv}</td><td>{cover}</td>"
            f"<td><a href='{j['url']}' target='_blank'>open</a></td>"
            f"</tr>"
        )

    status_options = "".join(
        f'<option value="{s}" {"selected" if s == status else ""}>{s}</option>'
        for s in ["discovered", "enriched", "scored", "tailored", "ready", "applied", "failed", "skipped"]
    )

    html = HTML.format(
        total=len(jobs),
        today=state.count_applications_today(db),
        limit=settings.daily_application_limit,
        status_options=status_options,
        min_score=min_score,
        rows="\n".join(rows) or "<tr><td colspan=10>no jobs match</td></tr>",
    )
    return HTMLResponse(html)


@app.get("/file")
def file(path: str) -> FileResponse:
    p = Path(path)
    settings = load_settings()
    allowed_root = settings.resolved_output_dir()
    # Security: only serve files inside output_dir.
    try:
        p.resolve().relative_to(allowed_root)
    except ValueError:
        return FileResponse(status_code=403, path="/dev/null")
    return FileResponse(p)


def serve(port: int = 8000) -> None:
    uvicorn.run(app, host="127.0.0.1", port=port, log_level="info")
