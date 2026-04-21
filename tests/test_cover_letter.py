"""Tests for cover_letter.py emdash guard. Integration-style, no network.

The guard itself is centralised in llm.py; we test that layer directly."""

from __future__ import annotations

import pytest

from applypilot_abdm import llm


class _FakeUsage:
    input_tokens = 1
    output_tokens = 1


class _FakeBlock:
    type = "text"

    def __init__(self, text: str) -> None:
        self.text = text


class _FakeResp:
    def __init__(self, text: str) -> None:
        self.content = [_FakeBlock(text)]
        self.usage = _FakeUsage()


def test_emdash_after_retry_raises(monkeypatch: pytest.MonkeyPatch) -> None:
    # Force every call to emit an emdash so the retry also fails.
    def fake_call(system: str, user: str, **kwargs):  # type: ignore[no-untyped-def]
        return llm.LLMResult(
            text="This contains an emdash \u2014 bad.",
            input_tokens=1,
            output_tokens=1,
            latency_ms=5,
        )

    monkeypatch.setattr(llm, "_call", fake_call)
    with pytest.raises(llm.EmdashDetected):
        llm.complete("sys", "user")


def test_clean_output_passes(monkeypatch: pytest.MonkeyPatch) -> None:
    def fake_call(system: str, user: str, **kwargs):  # type: ignore[no-untyped-def]
        return llm.LLMResult(text="Clean, no emdashes here.", input_tokens=1, output_tokens=1, latency_ms=5)

    monkeypatch.setattr(llm, "_call", fake_call)
    assert "emdash" in llm.complete("sys", "user").lower() or "Clean" in llm.complete("sys", "user")


def test_retry_recovers(monkeypatch: pytest.MonkeyPatch) -> None:
    # First call has emdash, retry is clean.
    calls: list[int] = []

    def fake_call(system: str, user: str, **kwargs):  # type: ignore[no-untyped-def]
        calls.append(1)
        text = "Bad \u2014 emdash." if len(calls) == 1 else "Clean version."
        return llm.LLMResult(text=text, input_tokens=1, output_tokens=1, latency_ms=5)

    monkeypatch.setattr(llm, "_call", fake_call)
    result = llm.complete("sys", "user")
    assert "\u2014" not in result
    assert len(calls) == 2
