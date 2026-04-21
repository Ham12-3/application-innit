"""Test Greenhouse handler against a local HTML fixture served over aiohttp."""

from __future__ import annotations

import asyncio
from pathlib import Path

import pytest

aiohttp = pytest.importorskip("aiohttp")
pw_async = pytest.importorskip("playwright.async_api")


FIXTURE = Path(__file__).parent / "fixtures" / "greenhouse_form.html"


async def _serve_and_test(tmp_path: Path) -> tuple[list[str], dict]:
    from aiohttp import web

    from applypilot_abdm.forms.greenhouse import GreenhouseHandler

    async def index(_request):  # type: ignore[no-untyped-def]
        return web.Response(body=FIXTURE.read_bytes(), content_type="text/html")

    cv = tmp_path / "cv.pdf"
    cv.write_bytes(b"%PDF-1.4 fake\n")
    cover = tmp_path / "cover.pdf"
    cover.write_bytes(b"%PDF-1.4 fake\n")

    app = web.Application()
    app.router.add_get("/", index)
    runner = web.AppRunner(app)
    await runner.setup()
    site = web.TCPSite(runner, "127.0.0.1", 0)
    await site.start()
    port = site._server.sockets[0].getsockname()[1]  # type: ignore[union-attr]
    url = f"http://127.0.0.1:{port}/"

    profile = {
        "personal": {
            "first_name": "Abdulhamid",
            "last_name": "Sonaike",
            "email": "mobolaji2309@gmail.com",
            "phone": "+447731879464",
        },
        "links": {
            "linkedin": "https://linkedin.com/in/abdulhamid-sonaike",
            "portfolio": "https://abdulhamid.dev",
        },
    }

    from playwright.async_api import async_playwright

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page()
        await page.goto(url)
        handler = GreenhouseHandler()
        unfilled = await handler.fill(page, profile, cv, cover, jd_text="")
        values = await page.evaluate(
            """() => ({
                first_name: document.getElementById('first_name').value,
                last_name: document.getElementById('last_name').value,
                email: document.getElementById('email').value,
                phone: document.getElementById('phone').value,
                linkedin: document.getElementById('linkedin_profile').value,
                portfolio: document.getElementById('website').value,
                resume_count: document.getElementById('resume').files.length,
                cover_count: document.getElementById('cover_letter').files.length,
            })"""
        )
        await browser.close()

    await runner.cleanup()
    return unfilled, values


@pytest.mark.asyncio
async def test_greenhouse_fills_all_known_fields(tmp_path: Path) -> None:
    unfilled, values = await _serve_and_test(tmp_path)
    assert unfilled == []
    assert values["first_name"] == "Abdulhamid"
    assert values["last_name"] == "Sonaike"
    assert values["email"] == "mobolaji2309@gmail.com"
    assert values["phone"] == "+447731879464"
    assert "linkedin" in values["linkedin"]
    assert "abdulhamid.dev" in values["portfolio"]
    assert values["resume_count"] == 1
    assert values["cover_count"] == 1
