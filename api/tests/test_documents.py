from uuid import uuid4

from sqlalchemy import text


def seed(c, guest=False):
    account = {"email": "doc@example.com", "password": "A1!synthetic document"}
    if not guest:
        c.post("/api/auth/register", json=account)
    content = {
        "contact": {"name": "Ada"},
        "facts": [{"id": str(uuid4()), "section": "skill", "title": "JS"}],
    }
    p = c.post("/api/profile", json=content).json()
    c.post("/api/profile/approve", json={"id": p["id"], "version": 1})
    job = c.post("/api/jobs", json={"description": "JavaScript required."}).json()
    request = {
        "job_id": job["id"],
        "profile_id": p["id"],
        "revision": 1,
        "request_id": str(uuid4()),
    }
    doc = c.post("/api/documents", json=request)
    assert doc.status_code == 201
    assert c.post("/api/documents", json=request).json() == doc.json()
    return account, doc.json()


def test_documents(live):
    c, conn = live
    account, d = seed(c)
    url = "/api/documents/" + d["id"]
    assert len(c.get("/api/documents").json()) == 1
    edit = {"body": d["body"], "version": 1, "request_id": str(uuid4())}
    edit["body"]["content"]["facts"][0]["details"] = "Edited"
    assert c.put(url, json=edit).json()["version"] == 2
    assert c.put(url, json=edit).json()["version"] == 2
    assert c.put(url, json=edit | {"request_id": str(uuid4())}).status_code == 409
    edit["body"]["content"]["facts"][0]["id"] = str(uuid4())
    assert (
        c.put(url, json=edit | {"version": 2, "request_id": str(uuid4())}).status_code
        == 422
    )
    restored = c.post(
        url + "/restore", json={"version": 2, "target": 1, "request_id": str(uuid4())}
    ).json()
    assert restored["version"] == 3 and restored["body"]["content"] == d["baseline"]
    assert len(c.get(url + "/history").json()) == 3
    c.post("/api/auth/register", json=account | {"email": "second@example.com"})
    assert c.get(url).status_code == 404
    assert c.delete(url + "?version=3").status_code == 404
    c.post("/api/auth/login", json=account)
    assert c.delete(url + "?version=2").status_code == 409
    assert c.delete(url + "?version=3").status_code == 204
    assert conn.scalar(text("SELECT COUNT(*) FROM document_versions")) == 0
