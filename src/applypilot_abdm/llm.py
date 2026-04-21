"""LLM wrapper that shells out to the Claude Code CLI.

Uses the `claude -p <prompt>` headless mode, which authenticates through the
user's existing Claude Code install. No ANTHROPIC_API_KEY required.

Public API is unchanged: callers use `complete(system, user)` exactly as before.
"""

from __future__ import annotations

import logging
import shutil
import subprocess
import time
from dataclasses import dataclass

log = logging.getLogger("applypilot_abdm.llm")
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(name)s %(levelname)s %(message)s",
)

EMDASH = "\u2014"

_CLAUDE_CMD = shutil.which("claude") or "claude"


class EmdashDetected(RuntimeError):
    """Raised when the emdash guard fails after a retry."""


class ClaudeCLIMissing(RuntimeError):
    """Raised when the claude CLI isn't on PATH."""


@dataclass
class LLMResult:
    text: str
    input_tokens: int
    output_tokens: int
    latency_ms: int


def _run_claude(prompt: str, *, timeout_s: int = 420) -> str:
    """Invoke `claude -p <prompt>` and return stdout text only."""
    if not shutil.which("claude"):
        raise ClaudeCLIMissing(
            "claude CLI not found on PATH. Install Claude Code or point JOB_HUNTER_SCRIPTS_PATH "
            "to a machine that has it."
        )

    # --output-format text strips tool-use noise and returns the plain response.
    # Prompt goes via stdin to avoid argv length / quoting issues.
    proc = subprocess.run(
        [_CLAUDE_CMD, "-p", "--output-format", "text"],
        input=prompt,
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=timeout_s,
    )
    if proc.returncode != 0:
        raise RuntimeError(
            f"claude -p exited {proc.returncode}. stderr: {proc.stderr.strip()[:500]}"
        )
    return proc.stdout.strip()


def _call(
    system: str,
    user: str,
    *,
    max_tokens: int = 4000,  # unused, kept for signature compatibility
    model: str | None = None,  # unused, Claude Code picks its own model
) -> LLMResult:
    prompt = f"{system}\n\n---\n\n{user}" if system else user
    t0 = time.monotonic()
    text = _run_claude(prompt)
    latency = int((time.monotonic() - t0) * 1000)
    # Claude Code CLI doesn't expose token counts in text mode. Estimate by chars/4.
    approx_in = len(prompt) // 4
    approx_out = len(text) // 4
    log.info(
        "claude -p call in~=%d out~=%d latency_ms=%d",
        approx_in,
        approx_out,
        latency,
    )
    return LLMResult(
        text=text,
        input_tokens=approx_in,
        output_tokens=approx_out,
        latency_ms=latency,
    )


def complete(
    system: str,
    user: str,
    *,
    max_tokens: int = 4000,
    model: str | None = None,
    emdash_guard: bool = True,
) -> str:
    """Call Claude Code, enforce the emdash guard, return text only.

    On first emdash violation, append a correction and retry once. Second failure
    raises EmdashDetected so the caller can mark the job failed.
    """
    result = _call(system, user, max_tokens=max_tokens, model=model)
    text = result.text

    if emdash_guard and EMDASH in text:
        log.warning("emdash detected, retrying with correction")
        corrected_system = (
            system
            + "\n\nIMPORTANT: Your previous output used the emdash character (U+2014). "
            "Regenerate without it. Use commas or full stops instead."
        )
        retry = _call(corrected_system, user, max_tokens=max_tokens, model=model)
        text = retry.text
        if EMDASH in text:
            raise EmdashDetected("LLM output contained emdash after retry.")

    return text
