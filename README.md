# applypilot-abdm

Autonomous job application pipeline for Abdulhamid Sonaike. Six stages:
discover, enrich, score, tailor, cover, apply.

## Install

```bash
python -m venv .venv
.venv/Scripts/activate                       # Windows
# source .venv/bin/activate                  # macOS/Linux

pip install -e ".[dev]"
playwright install chromium

cp .env.example .env
# No API key needed by default — LLM stages shell out to `claude -p` and use your
# existing Claude Code login. Only set ANTHROPIC_API_KEY + USE_CLAUDE_CLI=false
# if you'd rather pay per-token via the API.
```

### LLM backend

Default path: every Claude call goes through `claude -p "<prompt>" --output-format text`, which uses your existing Claude Code subscription auth.

- Pro: no API key, cost absorbed by your Pro/Max plan.
- Con: ~few seconds of CLI startup per call, so stage 4 (tailor) and 5 (cover) take a bit longer than the raw API would.
- Con: subject to Claude Code usage limits on your subscription.

Override by setting `USE_CLAUDE_CLI=false` and filling `ANTHROPIC_API_KEY` in `.env` to go direct to the Anthropic API.

## Configure

- `profile.json`            autofill values for ATS forms.
- `resume_facts.json`       immutable CV truth, the tailor stage refuses to fabricate outside it.
- `cv_template.md`          base CV the tailor rewrites per job.
- `searches.yaml`           which job boards to hit (boards list per search).
- `.env`                    API key, DB path, daily limits, scoring thresholds.

State lives at `~/.applypilot-abdm/state.db` (SQLite).

## Commands

```bash
applypilot-abdm init             # create state.db + applications/ folder
applypilot-abdm run              # stages 1-5 end-to-end
applypilot-abdm run --stage discover | enrich | score | tailor | cover
applypilot-abdm status           # pipeline summary table + score buckets
applypilot-abdm dashboard        # FastAPI UI at http://127.0.0.1:8000/
applypilot-abdm apply            # stage 6 (assist mode, default)
applypilot-abdm apply --dry-run  # fill every form, never submit
applypilot-abdm apply --auto     # submit without review, first use asks for ack
applypilot-abdm apply --job-id X # apply to one specific job
applypilot-abdm reset-failed     # bump failed jobs back to their last good stage
```

## Safety rails

- Daily application limit (`DAILY_APPLICATION_LIMIT`, default 30).
- CV tailor stage validates every company, year, and metric against
  `resume_facts.json`; fails the job if Claude hallucinates.
- Cover letter stage strips emdash (U+2014) on retry, fails on second violation.
- Work-auth mismatch detector refuses non-UK auto-submits.
- Dry-run mode marks `dry_run=1` in state.db and never burns daily budget.
- Every submitted form's full values stored in `submitted_form_snapshot` for audit.
- Workday detected and skipped; apply those manually.

## Running unattended

### Pattern A (safest) — cron stages 1-5 only

```
0 8 * * * cd ~/applypilot-abdm && .venv/bin/python -m applypilot_abdm.cli run >> ~/applypilot.log 2>&1
```

Every morning at 08:00 new tailored CVs and cover letters appear in
`applications/<company>-<role>/`. You review and apply manually.

### Pattern B — cron + assist-mode apply

Same cron for stages 1-5. When at your desk, run:

```bash
applypilot-abdm apply          # headful Chromium, fills each form, asks before submit
```

### Pattern C (risky, opt-in) — full auto

```
0 9 * * * cd ~/applypilot-abdm && .venv/bin/python -m applypilot_abdm.cli apply --auto --max 5 >> ~/applypilot.log 2>&1
```

Five auto-submissions per day, hard-capped. First run prompts for
`I UNDERSTAND` ack. Only enable after two weeks of assist-mode runs prove
quality is good.

## Architecture

```
stages/discover.py   wraps job-hunter discover_jobs; writes rows to state.db
stages/enrich.py     JSON-LD -> ATS selectors -> Claude HTML fallback
stages/score.py      wraps job-hunter score_jobs (rule-based, 100-pt rubric)
stages/tailor.py     Claude-tailored CV with regex hallucination guard
stages/cover_letter.py Claude cover letter with emdash guard
stages/apply.py      Playwright orchestrator, assist or auto mode

forms/greenhouse.py  selector-based (#first_name, etc.)
forms/lever.py       input[name=...] stable selectors
forms/ashby.py       label-text driven via Playwright get_by_label
forms/workday.py     detected and skipped
forms/generic.py     2-pass LLM fill-then-verify fallback

documents/cv_renderer.py     markdown -> DOCX (python-docx) + PDF (reportlab)
documents/cover_renderer.py  text -> DOCX + PDF

dashboard.py         FastAPI, 127.0.0.1 only, HTML table + PDF previews
```

## Tests

```bash
pytest                                  # all tests
pytest tests/test_state.py              # state wrapper
pytest tests/test_tailor.py             # hallucination guard
pytest tests/test_cover_letter.py       # emdash guard
pytest tests/test_forms_greenhouse.py   # Playwright + local fixture
```

## Model

Default: `claude-opus-4-7`. Override via `LLM_MODEL` in `.env`.
