from uuid import uuid4

import pytest
from alembic import command
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.config.settings import Settings
from app.db.session import build_engine, session_scope
from app.main import create_app


def test_missing_database():
    with TestClient(create_app(Settings(database_url=None))) as client:
        assert client.get("/api/ready").status_code == 503


def test_outage(monkeypatch):
    def fail(engine):
        raise SQLAlchemyError("sensitive")

    monkeypatch.setattr("app.main.session_scope", fail)
    url = SecretStr("postgresql://test.example.neon.tech/db?sslmode=require")
    with TestClient(create_app(Settings(database_url=url))) as client:
        response = client.get("/api/ready")
        assert response.status_code == 503
        assert "sensitive" not in response.text


def test_tls_required():
    with pytest.raises(ValueError):
        build_engine(
            SecretStr("postgresql://test.example.neon.tech/db?sslmode=disable")
        )


def test_revision_sql(capsys):
    command.upgrade(Config("alembic.ini"), "head", sql=True)
    assert "INSERT INTO alembic_version" in capsys.readouterr().out


def test_neon(request):
    if not request.config.getoption("--live-neon"):
        pytest.skip("Opt in with --live-neon")
    settings = Settings()
    url = settings.test_database_url
    assert url, "Set MERITLOOM_TEST_DATABASE_URL on a disposable Neon branch"
    engine = build_engine(url)
    host = engine.url.host
    assert "-pooler." not in host
    for other in (settings.database_url, settings.migration_url):
        if other:
            assert build_engine(other).url.host.replace("-pooler.", ".") != host
    schema = "test_" + uuid4().hex
    with engine.connect() as conn:
        with conn.begin() as transaction:
            conn.execute(text(f"CREATE SCHEMA {schema}"))
            conn.execute(text(f"SET LOCAL search_path TO {schema}"))
            config = Config("alembic.ini", attributes={"connection": conn})
            for action, target, revision in [
                (command.upgrade, "head", "0009"),
                (command.downgrade, "base", None),
                (command.upgrade, "head", "0009"),
            ]:
                action(config, target)
                assert (
                    MigrationContext.configure(conn).get_current_revision() == revision
                )
            transaction.rollback()
        assert (
            conn.scalar(text("SELECT to_regnamespace(:name)"), {"name": schema}) is None
        )
    with pytest.raises(RuntimeError), session_scope(engine) as session:
        session.execute(text(f"CREATE SCHEMA {schema}"))
        raise RuntimeError("rollback")
    with engine.connect() as conn:
        assert (
            conn.scalar(text("SELECT to_regnamespace(:name)"), {"name": schema}) is None
        )
    with TestClient(create_app(Settings(database_url=url))) as client:
        assert client.get("/api/ready").status_code == 200
