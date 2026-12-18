import pytest
from test_documents import seed


@pytest.mark.parametrize("mode", ["login", "register"])
def test_guest(live, mode):
    c, _ = live
    credentials = {"email": "guesttest@example.com", "password": "Eight!12"}
    if mode == "login":
        assert c.post("/api/auth/register", json=credentials).status_code == 201
        assert not c.post("/api/auth/guest").json()["guest"]
        c.post("/api/auth/logout")
    user = c.post("/api/auth/guest").json()
    assert user["guest"] and c.post("/api/auth/guest").json() == user
    _, doc = seed(c, True)
    path = f"/api/documents/{doc['id']}/export/"
    assert c.get(path + "pdf?version=2").status_code == 409
    assert c.get(path + "pdf?version=1").content.startswith(b"%PDF")
    assert c.get(path + "docx?version=1").status_code == 402
    assert c.post("/api/auth/guest").json() == user
    assert c.get(path + "pdf?version=1").status_code == 402
    assert (
        c.post(
            "/api/auth/register", json=credentials | {"password": "weakweak"}
        ).status_code
        == 422
    )
    account = c.post("/api/auth/" + mode, json=credentials).json()
    assert not account["guest"]
    assert (user["id"] == account["id"]) == (mode == "register")
    assert c.get(path + "docx?version=1").content.startswith(b"PK")
    assert bool(c.get("/api/profile").json()) == (mode == "register")
    c.post("/api/auth/logout")
    if mode == "login":
        c.post("/api/auth/login", json=credentials)
        assert c.get(path + "pdf?version=1").status_code == 404
