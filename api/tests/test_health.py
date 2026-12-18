import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.config.settings import Settings
from app.main import create_app


def test_liveness():
    with TestClient(create_app(Settings(environment="test"))) as client:
        response = client.get("/api/health")
        assert response.status_code == 200
        assert response.json() == {"status": "ok"}


def test_bad_environment(monkeypatch):
    monkeypatch.setenv("MERITLOOM_ENVIRONMENT", "invalid-value")
    with pytest.raises(ValidationError) as error:
        create_app()
    assert "invalid-value" not in str(error.value)


def test_production_schema_disabled():
    with TestClient(create_app(Settings(environment="production"))) as client:
        assert client.get("/api/openapi.json").status_code == 404
