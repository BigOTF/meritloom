import os
import subprocess
import sys
from io import BytesIO
from zipfile import ZipFile

LIMIT = 5 * 1024 * 1024
TEXT_LIMIT = 32000


def clean(text: str) -> str:
    value = text.strip()
    if not value or len(value) > TEXT_LIMIT or "\x00" in value:
        raise ValueError("Paste readable text up to 32,000 characters.")
    return value


def visible_link(url: str, text: str) -> bool:
    return url in text or url.removeprefix("https://") in text.split()


def pdf_text(page):
    # Map URI annotations to the text on the same baseline, never open a link.
    positions = []

    def visit(value, cm, tm, font, size):
        if value.strip():
            positions.append((tm[5] * cm[3] + tm[4] * cm[1] + cm[5], value.strip()))

    text = page.extract_text(visitor_text=visit)
    for annotation in (page["/Annots"] if page.get("/Annots") else [])[:100]:
        obj = annotation.get_object()
        action = obj.get("/A")
        if not action or not obj.get("/Rect"):
            continue
        uri = action.get_object().get("/URI")
        if (
            not isinstance(uri, str)
            or not uri.startswith(("https://", "http://"))
            or len(uri) > 500
            or visible_link(uri, text)
            or any(c.isspace() for c in uri)
        ):
            continue
        rect = obj["/Rect"]
        if len(rect) != 4:
            continue
        for y, label in positions:
            if float(rect[1]) - 3 <= y <= float(rect[3]) + 2 and text.count(label) == 1:
                text = text.replace(label, label + " " + uri, 1)
                break
    return text


def parse(kind: str, data: bytes) -> str:
    if kind == "pdf":
        from pypdf import PdfReader

        reader = PdfReader(BytesIO(data), strict=True)
        if reader.is_encrypted or len(reader.pages) > 12:
            raise ValueError
        return clean("\n".join(pdf_text(p) for p in reader.pages))
    from defusedxml.ElementTree import fromstring
    from docx import Document

    with ZipFile(BytesIO(data)) as archive:
        entries = archive.infolist()
        if (
            len(entries) > 512
            or len(set(archive.namelist())) != len(entries)
            or sum(i.file_size for i in entries) > 20 * LIMIT // 5
        ):
            raise ValueError
        for i in entries:
            name = i.filename.lower()
            if (
                name.startswith("/")
                or ".." in name
                or "\\" in name
                or i.flag_bits & 1
                or name.endswith(".bin")
                or i.file_size > max(65536, i.compress_size * 120)
            ):
                raise ValueError
            if name.endswith((".xml", ".rels")):
                fromstring(archive.read(i), forbid_dtd=True)
    doc = Document(BytesIO(data))

    def paragraph(p):
        links = [
            h.url
            for h in p.hyperlinks
            if h.url.startswith(("http://", "https://"))
            and not visible_link(h.url, p.text)
            and len(h.url) <= 500
            and not any(c.isspace() for c in h.url)
        ]
        return " ".join([p.text, *links]).strip()

    return clean(
        "\n".join(
            [paragraph(p) for p in doc.paragraphs]
            + [
                paragraph(p)
                for t in doc.tables
                for row in t.rows
                for cell in row.cells
                for p in cell.paragraphs
            ]
        )
    )


def extract(name: str, data: bytes) -> str:
    kind = name.rsplit(".", 1)[-1].lower()
    signatures = {"pdf": b"%PDF-", "docx": b"PK\x03\x04"}
    if (
        not data
        or len(data) > LIMIT
        or kind not in signatures
        or not data.startswith(signatures[kind])
    ):
        raise ValueError("Choose a valid PDF or DOCX up to 5 MiB.")
    try:
        child = subprocess.run(
            [sys.executable, "-I", __file__, kind],
            input=data,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            timeout=12,
            check=True,
            env={
                k: os.environ[k]
                for k in ("SYSTEMROOT", "TEMP", "TMP")
                if k in os.environ
            },
        )
        return clean(child.stdout.decode())
    except subprocess.SubprocessError:
        raise ValueError(
            "Unreadable, encrypted or oversized document. Paste its text instead."
        ) from None


if __name__ == "__main__":
    if os.name == "posix":
        import resource

        resource.setrlimit(resource.RLIMIT_AS, (320 * 1024**2,) * 2)
    sys.stdout.buffer.write(
        parse(sys.argv[1], sys.stdin.buffer.read(LIMIT + 1)).encode()
    )
