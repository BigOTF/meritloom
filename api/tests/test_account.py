from pydantic import SecretStr
from sqlalchemy import text

from app.routes import account


def test_mail(live, monkeypatch):
    client, conn = live
    address = {"email": "test@example.com"}
    password = {"password": "synthetic password one"}
    client.post("/api/auth/register", json=address | password)
    settings = client.app.state.settings
    settings.resend_key = SecretStr("fake")
    settings.sender = "test@example.com"
    sent = []

    def send(url, **kwargs):
        sent.append(kwargs["json"]["text"].split("=")[-1])
        return account.httpx.Response(202)

    monkeypatch.setattr(account.httpx, "post", send)
    assert client.post("/api/account/verify").status_code == 204
    verify = {"kind": "verify", "token": sent[-1]}
    assert client.post("/api/account/confirm", json=verify).status_code == 204
    assert client.post("/api/account/confirm", json=verify).status_code == 400
    assert client.get("/api/auth/me").json()["verified"]
    unknown = client.post("/api/account/recover", json={"email": "absent@example.com"})
    assert client.post("/api/account/recover", json=address).json() == unknown.json()
    reset = {"kind": "reset", "token": sent[-1], "password": "synthetic password two"}
    conn.execute(text("UPDATE mail_tokens SET expires_at=now()"))
    assert client.post("/api/account/confirm", json=reset).status_code == 400
    client.post("/api/account/recover", json=address)
    reset["token"] = sent[-1]
    assert client.post("/api/account/confirm", json=reset).status_code == 204
    assert client.get("/api/auth/me").status_code == 401
    assert (
        client.post(
            "/api/auth/login", json=address | {"password": reset["password"]}
        ).status_code
        == 200
    )
    assert client.post("/api/account/delete", json=password).status_code == 403
    assert (
        client.post(
            "/api/account/delete", json={"password": reset["password"]}
        ).status_code
        == 204
    )
    assert conn.scalar(text("SELECT count(*) FROM users")) == 0


def test_delivery_failure(monkeypatch):
    def fail(*args, **kwargs):
        raise account.httpx.ConnectError("offline")

    monkeypatch.setattr(account.httpx, "post", fail)
    settings = account.Settings(resend_key=SecretStr("fake"), sender="test@example.com")
    assert not account.send_link(settings, "test@example.com", "verify", "fake")
