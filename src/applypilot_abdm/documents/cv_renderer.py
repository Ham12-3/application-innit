"""Render tailored CV markdown to DOCX + PDF.

Minimal but presentable: parses headings, paragraphs, and bullets; writes a
Times-ish DOCX via python-docx and a styled PDF via reportlab.
"""

from __future__ import annotations

import re
from pathlib import Path

from docx import Document
from docx.shared import Pt
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer


def _parse(md: str) -> list[tuple[str, str]]:
    """Return a list of (kind, text) tokens: kind in h1|h2|h3|p|bullet|blank."""
    out: list[tuple[str, str]] = []
    for raw in md.splitlines():
        line = raw.rstrip()
        if not line.strip():
            out.append(("blank", ""))
            continue
        if line.startswith("### "):
            out.append(("h3", line[4:].strip()))
        elif line.startswith("## "):
            out.append(("h2", line[3:].strip()))
        elif line.startswith("# "):
            out.append(("h1", line[2:].strip()))
        elif re.match(r"^[-*]\s", line):
            out.append(("bullet", re.sub(r"^[-*]\s+", "", line)))
        else:
            out.append(("p", line))
    return out


def _md_to_html_inline(text: str) -> str:
    """Bold/italic passthrough for reportlab Paragraph."""
    text = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", text)
    text = re.sub(r"(?<!\*)\*([^*]+)\*(?!\*)", r"<i>\1</i>", text)
    return text


def render_docx(md: str, out_path: Path) -> Path:
    doc = Document()
    style = doc.styles["Normal"]
    style.font.name = "Calibri"
    style.font.size = Pt(10.5)

    for kind, text in _parse(md):
        if kind == "h1":
            p = doc.add_heading(text, level=0)
        elif kind == "h2":
            p = doc.add_heading(text, level=1)
        elif kind == "h3":
            p = doc.add_heading(text, level=2)
        elif kind == "bullet":
            doc.add_paragraph(text, style="List Bullet")
        elif kind == "p":
            doc.add_paragraph(text)
        elif kind == "blank":
            doc.add_paragraph("")

    out_path.parent.mkdir(parents=True, exist_ok=True)
    doc.save(str(out_path))
    return out_path


def render_pdf(md: str, out_path: Path) -> Path:
    styles = getSampleStyleSheet()
    h1 = ParagraphStyle(
        "cv_h1", parent=styles["Heading1"], fontSize=18, spaceAfter=4, spaceBefore=0
    )
    h2 = ParagraphStyle(
        "cv_h2", parent=styles["Heading2"], fontSize=13, spaceAfter=3, spaceBefore=10
    )
    h3 = ParagraphStyle(
        "cv_h3", parent=styles["Heading3"], fontSize=11, spaceAfter=2, spaceBefore=6
    )
    body = ParagraphStyle("cv_body", parent=styles["BodyText"], fontSize=10.5, leading=13)
    bullet = ParagraphStyle("cv_bullet", parent=body, leftIndent=14, bulletIndent=4, spaceAfter=2)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    doc = SimpleDocTemplate(
        str(out_path),
        pagesize=A4,
        leftMargin=1.8 * cm,
        rightMargin=1.8 * cm,
        topMargin=1.6 * cm,
        bottomMargin=1.6 * cm,
    )
    flow: list = []
    for kind, text in _parse(md):
        ht = _md_to_html_inline(text)
        if kind == "h1":
            flow.append(Paragraph(ht, h1))
        elif kind == "h2":
            flow.append(Paragraph(ht, h2))
        elif kind == "h3":
            flow.append(Paragraph(ht, h3))
        elif kind == "bullet":
            flow.append(Paragraph(f"• {ht}", bullet))
        elif kind == "p":
            flow.append(Paragraph(ht, body))
        elif kind == "blank":
            flow.append(Spacer(1, 4))

    doc.build(flow)
    return out_path


def render_both(md: str, folder: Path, basename: str = "cv") -> tuple[Path, Path]:
    docx_path = folder / f"{basename}.docx"
    pdf_path = folder / f"{basename}.pdf"
    render_docx(md, docx_path)
    render_pdf(md, pdf_path)
    return docx_path, pdf_path
