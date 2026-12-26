import subprocess
from io import BytesIO
from zipfile import ZIP_DEFLATED, ZipFile

import pytest
from docx import Document
from reportlab.pdfgen.canvas import Canvas

from app.services.ingest import LIMIT, clean, extract, parse


def test_documents():
    pdf = BytesIO()
    canvas = Canvas(pdf)
    canvas.drawString(20, 50, "Synthetic")
    canvas.save()
    assert extract("resume.pdf", pdf.getvalue()) == "Synthetic"
    doc = Document()
    doc.add_paragraph("Synthetic")
    data = BytesIO()
    doc.save(data)
    assert extract("example.docx", data.getvalue()) == "Synthetic"
    assert clean("  Example ") == "Example"


def test_rejections(monkeypatch):
    for data in [b"", b"PK", b"%PDF-" + b"x" * LIMIT]:
        with pytest.raises(ValueError):
            extract("a.pdf", data)
    for encryption in [None, "test"]:
        pdf = BytesIO()
        canvas = Canvas(pdf, encrypt=encryption)
        canvas.showPage()
        canvas.save()
        with pytest.raises(ValueError):
            parse("pdf", pdf.getvalue())
    for entry in ["../x", "word/document.xml"]:
        buf = BytesIO()
        with ZipFile(buf, "w", ZIP_DEFLATED) as z:
            z.writestr(entry, b"x" * 200000)
        with pytest.raises(ValueError):
            parse("docx", buf.getvalue())

    def timeout(*args, **kwargs):
        raise subprocess.TimeoutExpired("parse", 12)

    monkeypatch.setattr(subprocess, "run", timeout)
    with pytest.raises(ValueError):
        extract("a.pdf", b"%PDF-")


def test_embedded_link():
    pdf = BytesIO()
    canvas = Canvas(pdf)
    canvas.drawString(20, 50, "Portfolio")
    canvas.linkURL("https://example.org/demo", (20, 48, 80, 65))
    canvas.save()
    assert parse("pdf", pdf.getvalue()) == "Portfolio https://example.org/demo"


def test_visible_https_target():
    from app.services.ingest import visible_link

    assert visible_link("https://example.org", "Sample · example.org")
    assert not visible_link("https://example.org", "anotherexample.org")
    assert not visible_link("https://example.org/demo", "example.org")
