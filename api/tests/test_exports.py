from io import BytesIO
from uuid import uuid4
from xml.etree import ElementTree
from zipfile import ZipFile

import pytest
from pypdf import PdfReader

from app.schemas.document import Body
from app.schemas.profile import Contact, Content, Fact
from app.services.exports import render


@pytest.mark.parametrize("template", ["classic", "modern"])
@pytest.mark.parametrize("count", [1, 55])
def test_round_trip(template, count):
    rows = [
        Fact(
            id=uuid4(),
            section="project",
            title=f"Projet {i}",
            details="Built tools for 40 users & maintained https://example.com/docs",
        )
        for i in range(count)
    ]
    rows[0].url = "https://example.org/demo"
    rows[0].details += "\n" + "a" * 210
    body = Body(
        content=Content(
            contact=Contact(name="Renée Costa", github="github.com/demo"), facts=rows
        ),
        template=template,
        rejected=[],
    )
    pdf = PdfReader(BytesIO(render(body, "pdf")))
    assert (len(pdf.pages) == 1) == (count == 1)
    with ZipFile(BytesIO(render(body, "docx"))) as archive:
        xml = ElementTree.fromstring(archive.read("word/document.xml"))
        doc = " ".join(
            node.text or "" for node in xml.iter() if node.tag.endswith("}t")
        )
    for value in [doc, " ".join(p.extract_text() for p in pdf.pages)]:
        assert "github.com/demo" in value and "https://example.org/demo" in value
        assert value.index("Renée") < value.index("Projet 0")
        assert "https://example.com/docs" in value
        assert f"Projet {count - 1}" in value


@pytest.mark.parametrize("template", ["classic", "modern"])
def test_only_explicit_links_are_active(template):
    from docx import Document

    url = "https://example.org/demo?a=1&b=2"
    project = Fact(
        id=uuid4(),
        section="project",
        title="Timer",
        url=url,
        details="See https://other.example.org for background.",
    )
    body = Body(
        content=Content(
            contact=Contact(
                name="Sample", github="github.com/demo", website="example.org"
            ),
            facts=[project],
        ),
        template=template,
        rejected=[],
    )
    expected = {url, "https://github.com/demo", "https://example.org"}
    pdf = PdfReader(BytesIO(render(body, "pdf")))
    assert {a.get_object()["/A"]["/URI"] for a in pdf.pages[0]["/Annots"]} == expected
    assert url in pdf.pages[0].extract_text()
    doc = Document(BytesIO(render(body, "docx")))
    assert {r.target_ref for r in doc.part.rels.values() if r.is_external} == expected
    assert any(p.text == url for p in doc.paragraphs)
    assert all(p.paragraph_format.widow_control for p in doc.paragraphs)


def test_current_role():
    from pydantic import ValidationError

    role = {"id": uuid4(), "title": "Designer", "start": "2022-03", "end": "Present"}
    with pytest.raises(ValidationError):
        Fact(section="education", **role)
    fact = Fact(section="employment", stack="TypeScript", **role)
    body = Body(
        content=Content(contact=Contact(name="Sample"), facts=[fact]),
        template="classic",
        rejected=[],
    )
    assert "Present" in PdfReader(BytesIO(render(body, "pdf"))).pages[0].extract_text()
    with ZipFile(BytesIO(render(body, "docx"))) as archive:
        assert b"Present" in archive.read("word/document.xml")
        assert b"TypeScript" in archive.read("word/document.xml")


def test_private_download(live):
    from test_documents import seed

    c, _ = live
    login, d = seed(c)
    path = "/api/documents/" + d["id"] + "/export/pdf"
    assert c.get(path + "?version=2").status_code == 409
    r = c.get(path + "?version=1")
    assert r.content.startswith(b"%PDF") and "no-store" in r.headers["cache-control"]
    assert "attachment" in r.headers["content-disposition"]
    c.post("/api/auth/register", json=login | {"email": "other@example.com"})
    assert c.get(path + "?version=1").status_code == 404


@pytest.mark.parametrize("kind", ["docx", "pdf"])
def test_summary_order(kind):
    from docx import Document

    body = Body(
        content=Content(
            contact=Contact(name="Example"),
            facts=[
                Fact(id=uuid4(), section="employment", title="Designer"),
                Fact(
                    id=uuid4(),
                    section="goal",
                    title="Summary",
                    details="Product specialist.",
                ),
            ],
        ),
        template="modern",
        rejected=[],
    )
    data = BytesIO(render(body, kind))
    content = (
        PdfReader(data).pages[0].extract_text()
        if kind == "pdf"
        else " ".join(p.text for p in Document(data).paragraphs)
    )
    assert content.count("Summary") == 1
    assert (
        content.index("Example")
        < content.index("Summary")
        < content.index("Product specialist")
        < content.index("Experience")
    )


def test_education_fields():
    fact = Fact(
        id=uuid4(),
        section="education",
        title="BSc, Physics | Example College | 2018 – 2022",
    )
    assert (fact.degree, fact.title, fact.organization, fact.start, fact.end) == (
        "BSc",
        "Physics",
        "Example College",
        "2018",
        "2022",
    )
    body = Body(
        content=Content(contact=Contact(name="Example"), facts=[fact]),
        template="classic",
        rejected=[],
    )
    assert (
        "BSc, Physics"
        in PdfReader(BytesIO(render(body, "pdf"))).pages[0].extract_text()
    )


def test_skill_category():
    from app.services.exports import blocks

    skill = Fact(
        id=uuid4(), section="skill", title="Frontend", details="React\nJavaScript"
    )
    body = Body(
        content=Content(contact=Contact(), facts=[skill]),
        template="classic",
        rejected=[],
    )
    assert ("info", "Frontend: React, JavaScript") in blocks(body)


def test_header_and_breaks():
    from app.services.exports import blocks, keep

    body = Body(
        content=Content(
            contact=Contact(
                name="Alex Rivers", github="github.com/demo", website="example.org"
            ),
            facts=[
                Fact(
                    id=uuid4(),
                    section="employment",
                    title="Senior Engineer",
                    organization="Example Studio",
                    details="Built a dashboard.",
                )
            ],
        ),
        template="classic",
        rejected=[],
    )
    rows = blocks(body)
    assert rows[1] == ("contact", "github.com/demo · example.org")
    assert [keep(rows, i) for i in range(2, len(rows))] == [True, True, True, False]
    assert b"Times-Bold" in render(body, "pdf")
