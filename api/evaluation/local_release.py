"""Check the built static site and fictional document round trips without services."""

from pathlib import Path
from uuid import uuid4

from fastapi.testclient import TestClient

from app.config.settings import Settings
from app.main import PublicFiles, create_app
from app.schemas.document import Body
from app.schemas.profile import Contact, Content, Fact
from app.services.exports import render
from app.services.ingest import extract


def run() -> None:
    settings = Settings(_env_file=None, environment="test", database_url=None)
    with TestClient(create_app(settings)) as client:
        for path in ["/", "/import/", "/dashboard/chat/", "/editor/"]:
            response = client.get(path)
            if (
                response.status_code != 200
                or "text/html" not in response.headers["content-type"]
            ):
                raise RuntimeError("Missing static page " + path)
        public = PublicFiles(
            directory=Path(__file__).resolve().parents[2] / "web" / "out"
        )
        if public.lookup_path("admin/index.html")[1] is not None:
            raise RuntimeError("Static admin route exposed")
        for path in ("/admin/", "/admin/index.html", "/api/admin/metrics"):
            denied = client.get(path)
            if denied.status_code != 503 or denied.json() != {
                "detail": "Database unavailable"
            }:
                raise RuntimeError("Admin not closed during database outage")
        if client.get("/api/health").status_code != 200:
            raise RuntimeError("Health check failed")
        for template in ("classic", "modern"):
            if not client.get(f"/sample-{template}.png").content.startswith(b"\x89PNG"):
                raise RuntimeError("Sample image missing")
    print("Static pages, assets, health and admin exclusion passed")
    content = Content(
        contact=Contact(name="Sample Candidate", website="example.org"),
        facts=[
            Fact(
                id=uuid4(),
                section="project",
                title="Demo Timer",
                url="https://demo.example.net/tool",
                details="Built a timer.",
            )
        ],
    )
    for template in ("classic", "modern"):
        body = Body(content=content, template=template, rejected=[])
        for kind in ("pdf", "docx"):
            text = extract("demo." + kind, render(body, kind))
            if text.splitlines()[:2] != ["Sample Candidate", "example.org"]:
                raise RuntimeError(f"{template} {kind} contact lines merged")
            for value in (
                "Sample Candidate",
                "example.org",
                "Demo Timer",
                "https://demo.example.net/tool",
                "Built a timer.",
            ):
                if text.count(value) != 1:
                    raise RuntimeError(
                        f"{template} {kind} round trip mismatch for {value}"
                    )
            print(template, kind, "round trip passed")


if __name__ == "__main__":
    run()
