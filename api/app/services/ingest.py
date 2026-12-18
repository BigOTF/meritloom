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


def parse(kind: str, data: bytes) -> str:
    if kind == "pdf":
        from pypdf import PdfReader

        reader = PdfReader(BytesIO(data), strict=True)
        if reader.is_encrypted or len(reader.pages) > 12:
            raise ValueError
        return clean("\n".join(p.extract_text() for p in reader.pages))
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
    return clean(
        "\n".join(
            [p.text for p in doc.paragraphs]
            + [cell.text for t in doc.tables for row in t.rows for cell in row.cells]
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
