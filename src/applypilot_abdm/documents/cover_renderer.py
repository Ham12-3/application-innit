"""Render a cover letter (plain text body) to DOCX + PDF."""

from __future__ import annotations

from pathlib import Path

from docx import Document
from docx.shared import Pt
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer


def render_docx(text: str, out_path: Path) -> Path:
    doc = Document()
    style = doc.styles["Normal"]
    style.font.name = "Calibri"
    style.font.size = Pt(11)

    for para in text.strip().split("\n\n"):
        doc.add_paragraph(para.strip())

    out_path.parent.mkdir(parents=True, exist_ok=True)
    doc.save(str(out_path))
    return out_path


def render_pdf(text: str, out_path: Path) -> Path:
    styles = getSampleStyleSheet()
    body = ParagraphStyle(
        "cover_body",
        parent=styles["BodyText"],
        fontSize=11,
        leading=15,
        spaceAfter=8,
    )

    out_path.parent.mkdir(parents=True, exist_ok=True)
    doc = SimpleDocTemplate(
        str(out_path),
        pagesize=A4,
        leftMargin=2.2 * cm,
        rightMargin=2.2 * cm,
        topMargin=2.2 * cm,
        bottomMargin=2.2 * cm,
    )
    flow: list = []
    for para in text.strip().split("\n\n"):
        flow.append(Paragraph(para.replace("\n", "<br/>"), body))
        flow.append(Spacer(1, 4))
    doc.build(flow)
    return out_path


def render_both(text: str, folder: Path, basename: str = "cover_letter") -> tuple[Path, Path]:
    docx_path = folder / f"{basename}.docx"
    pdf_path = folder / f"{basename}.pdf"
    render_docx(text, docx_path)
    render_pdf(text, pdf_path)
    return docx_path, pdf_path
