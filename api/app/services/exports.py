import re
from collections.abc import Iterator
from html import escape
from io import BytesIO
from pathlib import Path
from threading import Lock
from typing import Literal

import reportlab
from docx import Document
from docx.opc.constants import RELATIONSHIP_TYPE as RT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Mm, Pt, RGBColor
from pypdf import PdfReader
from reportlab.lib.colors import HexColor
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
SIZE = {
    "name": 27,
    "contact": 9,
    "section": 12,
    "title": 11.5,
    "meta": 9.5,
    "info": 10.5,
    "bullet": 10.5,
}
SPACE = {"section": 13, "title": 7, "name": 0, "contact": 5}
BOLD = {"name", "section", "title"}


def ink(kind: str, modern: bool) -> str:
    if kind in {"contact", "meta"}:
        return "415565"
    if kind == "section" and modern:
        return "006550"
    return "142C39"


class SectionHeading(Paragraph):
    def draw(self):
        super().draw()
        self.canv.saveState()
        self.canv.setStrokeColor(self.style.textColor)
        self.canv.setLineWidth(0.7)
        self.canv.line(0, -2, self.width, -2)
        self.canv.restoreState()


def blocks(body: Body) -> list[tuple[str, str]]:
    contact = body.content.contact
    rows = [
        ("name", contact.name),
        (
            "contact",
            " · ".join(filter(None, [contact.email, contact.phone, contact.location])),
        ),
    ]
    rows.append(
        (
            "contact",
            " · ".join(
                filter(None, [contact.github, contact.linkedin, contact.website])
            ),
        )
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
                    ("meta", " · ".join(filter(None, [fact.organization, dates]))),
                ]
            )
            if fact.url:
                rows.append(("meta", fact.url))
            if fact.stack:
                rows.append(("meta", "Technologies: " + fact.stack))
            rows.extend(("bullet", line) for line in fact.details.splitlines())
    return [(kind, " ".join(value.split())) for kind, value in rows if value.strip()]


def link_parts(
    kind: str, value: str, urls: set[str]
) -> Iterator[tuple[str, str | None]]:
    if kind not in {"contact", "meta"}:
        yield value, None
        return
    for index, part in enumerate(value.split(" · ")):
        if index:
            yield " · ", None
        target = None
        if part in urls and re.fullmatch(
            r"""(?:https?://)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[/?#][^\s<>"'\\]*)?""",
            part,
            flags=re.IGNORECASE | re.ASCII,
        ):
            has_scheme = part.lower().startswith(("http://", "https://"))
            target = part if has_scheme else "https://" + part
        yield part, target


def make_pdf(rows, modern, out, urls):
    story = []
    for i, (kind, value) in enumerate(rows):
        font = "VeraBold" if kind in BOLD else "Vera"
        if any(ord(c) not in pdfmetrics.getFont(font).face.charToGlyph for c in value):
            raise ValueError("Unsupported glyph")
        if not modern:
            try:
                value.encode("cp1252")
            except UnicodeEncodeError:
                pass
            else:
                font = "Times-Bold" if kind in BOLD else "Times-Roman"
        style = ParagraphStyle(
            kind,
            fontName=font,
            fontSize=SIZE[kind],
            leading=SIZE[kind] * 1.35,
            spaceBefore=SPACE.get(kind, 2),
            spaceAfter=6 if kind == "section" else 0,
            textColor=HexColor("#" + ink(kind, modern)),
            leftIndent=12 if kind == "bullet" else 0,
            bulletFontName="Vera",
            bulletFontSize=9,
            alignment=1 if not modern and kind in {"name", "contact"} else 0,
            keepWithNext=keep(rows, i),
            allowWidows=False,
            allowOrphans=False,
            splitLongWords=True,
        )
        paragraph = SectionHeading if kind == "section" else Paragraph
        story.append(
            paragraph(
                "".join(
                    f'<link href="{escape(target)}"><u>{escape(text)}</u></link>'
                    if target
                    else escape(text)
                    for text, target in link_parts(kind, value, urls)
                ),
                style,
                bulletText="•" if kind == "bullet" else None,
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


def keep(rows, i):
    if i + 1 >= len(rows):
        return False
    kind = rows[i][0]
    return (
        kind in {"section", "name"}
        or (kind == "contact" and rows[i + 1][0] == "contact")
        or (kind in {"meta", "title"} and rows[i + 1][0] in {"meta", "bullet"})
    )


def make_docx(rows, modern, out, urls):
    doc = Document()
    section = doc.sections[0]
    section.page_width = Mm(210)
    section.page_height = Mm(297)
    section.left_margin = section.right_margin = Mm(17)
    section.top_margin = section.bottom_margin = Mm(15)
    for i, (kind, value) in enumerate(rows):
        p = doc.add_paragraph(
            style={"section": "Heading 1", "bullet": "List Bullet"}.get(kind, "Normal")
        )
        fmt = p.paragraph_format
        fmt.keep_with_next = keep(rows, i)
        fmt.widow_control = True
        fmt.space_before = Pt(SPACE.get(kind, 2))
        fmt.space_after = Pt(6 if kind == "section" else 0)
        fmt.line_spacing = 1.12
        if kind == "section":
            borders = OxmlElement("w:pBdr")
            rule = OxmlElement("w:bottom")
            for key, val in {
                "val": "single",
                "sz": "6",
                "space": "2",
                "color": ink(kind, modern),
            }.items():
                rule.set(qn("w:" + key), val)
            borders.append(rule)
            p._p.get_or_add_pPr().insert_element_before(borders, "w:spacing")
        if kind in {"name", "contact"} and not modern:
            p.alignment = 1
        for text, target in link_parts(kind, value, urls):
            run = p.add_run(text)
            run.font.name = "Arial" if modern else "Times New Roman"
            run.font.size = Pt(SIZE[kind])
            run.bold = kind in BOLD
            run.font.color.rgb = RGBColor.from_string(ink(kind, modern))
            if target:
                run.underline = True
                link = OxmlElement("w:hyperlink")
                link.set(
                    qn("r:id"), p.part.relate_to(target, RT.HYPERLINK, is_external=True)
                )
                link.append(run._r)
                p._p.append(link)
    doc.save(out)


def render(body: Body, kind: Kind) -> bytes:
    rows = blocks(body)
    if not rows or sum(len(v) for _, v in rows) > 60000 or len(rows) > 1000:
        raise ValueError("Check document size")
    out = BytesIO()
    modern = body.template == "modern"
    contact = body.content.contact
    urls = {contact.github, contact.linkedin, contact.website}
    urls.update(f.url for f in body.content.facts if f.section == "project")
    if kind == "pdf":
        with PDF_LOCK:
            make_pdf(rows, modern, out, urls)
        actual = "".join(p.extract_text() for p in PdfReader(out).pages)
    else:
        make_docx(rows, modern, out, urls)
        actual = "".join(p.text for p in Document(out).paragraphs)

    def normalize(s):
        return re.sub(r"[\s•]", "", s)

    if normalize(actual) != normalize("".join(v for _, v in rows)):
        raise ValueError("Text verification failed")
    return out.getvalue()
