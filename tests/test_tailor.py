"""Tests for the tailor stage's hallucination guard."""

from __future__ import annotations

from applypilot_abdm.stages.tailor import _validate


def _sample_facts() -> dict:
    return {
        "roles": [
            {
                "company": "Genie AI",
                "bullets": ["Reduced API response time from 420ms to 190ms (55% faster)"],
                "stack": ["Node.js", "Express.js"],
            }
        ],
        "skills": {"languages": ["Python", "TypeScript"]},
    }


def test_clean_cv_passes_validator() -> None:
    cv = """# Name
**Genie AI**
- Reduced API response time from 420ms to 190ms (55% faster).
"""
    assert _validate(cv, _sample_facts()) == []


def test_fabricated_metric_is_caught() -> None:
    cv = """# Name
**Genie AI**
- Reduced latency by 99% (fabricated, not in facts).
"""
    offenders = _validate(cv, _sample_facts())
    assert any(o.startswith("metric:99") for o in offenders)


def test_fabricated_company_is_caught() -> None:
    cv = """# Name
**MadeUp Corp**
- Reduced latency.
"""
    offenders = _validate(cv, _sample_facts())
    assert any("MadeUp" in o for o in offenders)


def test_allowed_section_headers_not_flagged() -> None:
    cv = """# Name
## Experience
## Skills
## Education
"""
    assert _validate(cv, _sample_facts()) == []
