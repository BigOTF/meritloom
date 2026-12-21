import re
from html import escape
from io import BytesIO
from pathlib import Path
from threading import Lock
from typing import Literal

import reportlab
from docx import Document
from docx.shared import Mm, Pt, RGBColor
from pypdf import PdfReader
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate

from app.schemas.document import Body

Kind = Literal["pdf", "docx"]
MEDIA = {
    "pdf": "application/pdf",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}
FONT = Path(reportlab.__file__).parent / "fonts"
for name, file in [("Vera", "Vera.ttf"), ("VeraBold", "VeraBd.ttf")]:
    pdfmetrics.registerFont(TTFont(name, str(FONT / file)))
PDF_LOCK = Lock()
HEADINGS = {
    "employment": "Experience",
    "skill": "Skills",
    "education": "Education",
    "achievement": "Achievements",
    "project": "Projects",
    "goal": "Profile",
    "certification": "Certifications",
}
SIZE = {"name": 22, "section": 12, "title": 11, "info": 10, "bullet": 10}


def blocks(body: Body) -> list[tuple[str, str]]:
    contact = body.content.contact
    rows = [
        ("name", contact.name),
        (
            "info",
            " · ".join(filter(None, [contact.email, contact.phone, contact.location])),
        ),
    ]
    rows.extend(
        ("info", link)
        for link in (contact.github, contact.linkedin, contact.website)
        if link
    )
    facts = body.content.facts
    summaries = [
        f
        for f in facts
        if f.section == "goal"
        and f.title.casefold() in {"summary", "professional summary"}
        and f.details
    ]
    if summaries:
        rows.append(("section", "Summary"))
        rows.extend(("info", f.details) for f in summaries)
    remaining = [f for f in facts if f not in summaries]
    for key in dict.fromkeys(f.section for f in remaining):
        rows.append(("section", HEADINGS[key]))
        for fact in remaining:
            if fact.section != key:
                continue
            if key == "skill":
                items = ", ".join(
                    line.strip() for line in fact.details.splitlines() if line.strip()
                )
                value = fact.title
                if items:
                    value = (
                        items
                        if fact.title == "Skills"
                        else f"{fact.title.rstrip(':')}: {items}"
                    )
                rows.append(("info", value))
                continue
            dates = " – ".join(filter(None, [fact.start, fact.end]))
            rows.extend(
                [
                    ("title", ", ".join(filter(None, [fact.degree, fact.title]))),
                    ("info", " · ".join(filter(None, [fact.organization, dates]))),
                ]
            )
            if fact.url:
                rows.append(("info", fact.url))
            if fact.stack:
                rows.append(("info", "Technologies: " + fact.stack))
            rows.extend(("bullet", line) for line in fact.details.splitlines())
    return [(kind, " ".join(value.split())) for kind, value in rows if value.strip()]


def make_pdf(rows, modern, out):
    story = []
    for kind, value in rows:
        font = "VeraBold" if kind in {"name", "section", "title"} else "Vera"
        if any(ord(c) not in pdfmetrics.getFont(font).face.charToGlyph for c in value):
            raise ValueError("Unsupported glyph")
        style = ParagraphStyle(
            kind,
            fontName=font,
            fontSize=SIZE[kind],
            leading=SIZE[kind] * 1.35,
            spaceBefore=11 if kind == "section" else 5 if kind == "title" else 2,
            textColor="#087457"
            if modern and kind in {"section", "name"}
            else "#15262A",
            leftIndent=12 if kind == "bullet" else 0,
            bulletFontName="Vera",
            bulletFontSize=9,
            alignment=1 if not modern and kind == "name" else 0,
            keepWithNext=kind in {"name", "section"},
            splitLongWords=True,
        )
        story.append(
            Paragraph(
                escape(value), style, bulletText="•" if kind == "bullet" else None
            )
        )
    SimpleDocTemplate(
        out,
        pagesize=A4,
        leftMargin=44,
        rightMargin=44,
        topMargin=36,
        bottomMargin=36,
        title="Resume",
    ).build(story)


def make_docx(rows, modern, out):
    doc = Document()
    section = doc.sections[0]
    section.page_width = Mm(210)
    section.page_height = Mm(297)
    section.left_margin = section.right_margin = Mm(17)
    section.top_margin = section.bottom_margin = Mm(15)
    for kind, value in rows:
        p = doc.add_paragraph(
            style={"section": "Heading 1", "bullet": "List Bullet"}.get(kind, "Normal")
        )
        fmt = p.paragraph_format
        fmt.keep_with_next = kind in {"name", "section"}
        fmt.space_before = Pt(10 if kind == "section" else 3)
        fmt.space_after = Pt(2)
        if kind == "name" and not modern:
            p.alignment = 1
        run = p.add_run(value)
        run.font.name = "Arial" if modern else "Georgia"
        run.font.size = Pt(SIZE[kind])
        run.bold = kind in {"name", "section", "title"}
        run.font.color.rgb = RGBColor.from_string(
            "087457" if modern and kind in {"section", "name"} else "15262A"
        )
    doc.save(out)


def render(body: Body, kind: Kind) -> bytes:
    rows = blocks(body)
    if not rows or sum(len(v) for _, v in rows) > 60000 or len(rows) > 1000:
        raise ValueError("Check document size")
    out = BytesIO()
    modern = body.template == "modern"
    if kind == "pdf":
        with PDF_LOCK:
            make_pdf(rows, modern, out)
        actual = "".join(p.extract_text() for p in PdfReader(out).pages)
    else:
        make_docx(rows, modern, out)
        actual = "".join(p.text for p in Document(out).paragraphs)

    def normalize(s):
        return re.sub(r"[\s•]", "", s)

    if normalize(actual) != normalize("".join(v for _, v in rows)):
        raise ValueError("Text verification failed")
    return out.getvalue()
