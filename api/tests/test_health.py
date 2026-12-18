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


@pytest.mark.parametrize(
    "environment,expected", [("development", 404), ("production", 403)]
)
def test_local_proxy(environment, expected):
    settings = Settings(_env_file=None, environment=environment)
    with TestClient(create_app(settings)) as client:
        headers = {"origin": "http://localhost:3000"}
        assert client.post("/api/probe", headers=headers).status_code == 403
        headers["X-Meritloom"] = "1"
        assert client.post("/api/probe", headers=headers).status_code == expected
