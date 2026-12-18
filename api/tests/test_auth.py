from fastapi.testclient import TestClient
from sqlalchemy import text

from app.config.settings import Settings
from app.main import create_app
from app.security.session import COOKIE, digest

data = {"email": "sample@example.com", "password": "A1!a long synthetic passphrase"}


def test_origin_and_header():
    with TestClient(create_app(Settings(origin="https://example.com"))) as client:
        assert client.post("/api/auth/logout").status_code == 403
        assert (
            client.post(
                "/api/auth/logout", headers={"origin": "https://example.com"}
            ).status_code
            == 403
        )
        assert (
            client.post(
                "/api/auth/logout",
                headers={"origin": "https://evil.example", "x-meritloom": "1"},
            ).status_code
            == 403
        )


def test_sessions(live):
    c, conn = live
    account = c.post("/api/auth/register", json=data)
    assert account.status_code == 201
    assert (
        "HttpOnly" in account.headers["set-cookie"]
        and "Secure" in account.headers["set-cookie"]
    )
    assert conn.scalar(text("SELECT password_hash FROM users")).startswith("$argon2id$")
    token = c.cookies[COOKIE]
    assert conn.scalar(text("SELECT digest FROM sessions")) == digest(token)
    assert c.post("/api/auth/login", json=data).status_code == 200
    assert c.cookies[COOKIE] != token
    assert conn.scalar(text("SELECT count(*) FROM sessions")) == 1
    assert c.get("/api/auth/me").json() == account.json()
    conn.execute(text("UPDATE sessions SET expires_at=now()"))
    assert c.get("/api/auth/me").status_code == 401
    second = c.post("/api/auth/register", json={**data, "email": "other@example.com"})
    assert c.get("/api/auth/me").json()["id"] != account.json()["id"]
    assert second.status_code == 201
    assert c.post("/api/auth/logout").status_code == 204
    assert c.get("/api/auth/me").status_code == 401
    assert (
        c.post(
            "/api/auth/login", json={**data, "password": "A1!incorrect long password"}
        ).status_code
        == 401
    )
    conn.execute(text("UPDATE attempts SET attempts=99"))
    assert c.post("/api/auth/login", json=data).status_code == 429
