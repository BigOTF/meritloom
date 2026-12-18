from uuid import uuid4

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.config.settings import Settings
from app.db.session import build_engine
from app.main import create_app


@pytest.fixture
def live(request):
    if not request.config.getoption("--live-neon"):
        pytest.skip("Requires disposable Neon branch")
    settings = Settings()
    url = settings.test_database_url
    assert url
    engine = build_engine(url)
    host = engine.url.host
    assert "-pooler." not in host
    for other in (settings.database_url, settings.migration_url):
        if other:
            assert build_engine(other).url.host.replace("-pooler.", ".") != host
    with engine.connect() as conn, conn.begin() as tx:
        schema = "case_" + uuid4().hex
        conn.execute(text(f"CREATE SCHEMA {schema}"))
        conn.execute(text(f"SET LOCAL search_path TO {schema}"))
        command.upgrade(Config("alembic.ini", attributes={"connection": conn}), "head")
        app = create_app(
            Settings(environment="test", database_url=None, origin="https://testserver")
        )
        app.state.engine = conn
        with TestClient(
            app,
            base_url="https://testserver",
            headers={"Origin": "https://testserver", "X-Meritloom": "1"},
        ) as client:
            yield client, conn
        tx.rollback()


def pytest_addoption(parser):
    parser.addoption(
        "--live-neon", action="store_true", help="Require live Neon checks"
    )
