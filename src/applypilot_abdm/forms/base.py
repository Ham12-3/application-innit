"""Abstract form handler."""

from __future__ import annotations

from abc import ABC, abstractmethod
from pathlib import Path
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from playwright.async_api import Page


class FormHandler(ABC):
    """Base class every ATS handler implements.

    fill() must populate every identifiable field up to but NOT including the
    final submit button. submit() clicks the final submit button. Orchestrator
    calls fill(), verify_required_fields(), and (depending on mode) submit().
    """

    name: str = "base"

    @abstractmethod
    async def fill(
        self,
        page: Page,
        profile: dict[str, Any],
        cv_path: Path,
        cover_letter_path: Path,
        jd_text: str,
    ) -> list[str]:
        """Fill every field. Return list of labels for fields that couldn't be filled."""

    async def submit(self, page: Page) -> None:
        """Click the final submit button. Default: look for button[type=submit]."""
        await page.click("button[type=submit]", timeout=5000)

    async def verify_required_fields(self, page: Page) -> list[str]:
        """Return labels of required fields still empty."""
        script = """
        () => {
            const missing = [];
            const req = document.querySelectorAll('[required]');
            for (const el of req) {
                const tag = el.tagName.toLowerCase();
                let empty = false;
                if (tag === 'input') {
                    if (el.type === 'checkbox' || el.type === 'radio') {
                        const group = document.querySelectorAll(
                            `input[name="${el.name}"]`
                        );
                        empty = ![...group].some(g => g.checked);
                    } else if (el.type === 'file') {
                        empty = !el.files || el.files.length === 0;
                    } else {
                        empty = !el.value || !el.value.trim();
                    }
                } else if (tag === 'textarea') {
                    empty = !el.value || !el.value.trim();
                } else if (tag === 'select') {
                    empty = !el.value;
                }
                if (empty) {
                    const label = el.closest('label') ||
                        document.querySelector(`label[for="${el.id}"]`);
                    missing.push(label ? label.innerText.trim() : (el.name || el.id || tag));
                }
            }
            return missing;
        }
        """
        result = await page.evaluate(script)
        return list(result or [])
