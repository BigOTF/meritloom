from uuid import uuid4

from sqlalchemy import text


def seed(c, guest=False, fact=None):
    account = {"email": "doc@example.com", "password": "A1!synthetic document"}
    if not guest:
        c.post("/api/auth/register", json=account)
    content = {
        "contact": {"name": "Ada"},
        "facts": [fact or {"id": str(uuid4()), "section": "skill", "title": "JS"}],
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


def test_confirm_draft(live):
    c, _ = live
    fact = {
        "id": str(uuid4()),
        "section": "employment",
        "title": "Developer",
        "details": "Designed user interfaces for checkout.",
    }
    _, base = seed(c, fact=fact)
    doc = c.post(
        "/api/documents/generate",
        json={
            "description": "UI required.",
            "request_id": str(uuid4()),
            "profile_id": base["profile_id"],
            "revision": 1,
        },
    ).json()
    path = "/api/documents/" + doc["id"]
    data = {"fact_id": fact["id"], "version": 1, "term": "UI"}
    draft = c.post(path + "/draft", json=data).json()
    assert draft["text"] == "Designed user interfaces (UI) for checkout."
    assert c.get(path).json()["version"] == 1
    update = c.post(
        path + "/evidence",
        json=data
        | {
            "request_id": str(uuid4()),
            "answer": draft["text"],
            "replace_index": draft["replace_index"],
        },
    ).json()
    assert update["body"]["content"]["facts"][0]["details"] == draft["text"]
    assert update["alignment"]["after"] == 100
    assert c.post(path + "/draft", json=data).status_code == 409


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


def test_chat_document(live):
    c, _ = live
    _, base = seed(c)
    data = {
        "title": "Engineer",
        "description": "JavaScript required.",
        "request_id": str(uuid4()),
        "profile_id": base["profile_id"],
        "revision": 1,
    }
    url = "/api/documents/generate"
    result = c.post(url, json=data)
    assert result.status_code == 201
    doc = result.json()
    assert doc["alignment"]["after"] == 100
    assert doc["body"]["content"] == doc["proposal"]
    assert doc["proposal"]["facts"][0]["title"] == "JavaScript (JS)"
    assert c.get("/api/profile").json()["content"] == doc["baseline"]
    assert c.post(url, json=data).json() == doc
    assert c.post(url, json=data | {"title": "Another"}).status_code == 409
    assert (
        c.get("/api/documents/" + doc["id"] + "/export/pdf?version=1").status_code
        == 200
    )
    c.post(
        "/api/auth/register",
        json={"email": "outsider@example.com", "password": "A1!synthetic outsider"},
    )
    assert c.post(url, json=data).status_code in {404, 409}
    assert c.get("/api/documents").json() == []


def test_chat_evidence(live):
    c, _ = live
    _, base = seed(c)
    doc = c.post(
        "/api/documents/generate",
        json={
            "description": "JavaScript and SQL required.",
            "request_id": str(uuid4()),
            "profile_id": base["profile_id"],
            "revision": 1,
        },
    ).json()
    assert doc["alignment"]["after"] == 50
    url = "/api/documents/" + doc["id"]
    path = url + "/evidence"
    data = {
        "request_id": str(uuid4()),
        "version": 1,
        "fact_id": doc["proposal"]["facts"][0]["id"],
        "term": "SQL",
        "answer": "Wrote SQL reports for inventory.",
    }
    assert c.post(path, json=data | {"answer": "Never used SQL."}).status_code == 422
    updated = c.post(path, json=data).json()
    assert updated["alignment"]["after"] == 100
    assert updated["body"]["content"]["facts"][0]["details"] == data["answer"]
    assert c.post(path, json=data).json() == updated
    assert c.post(path, json=data | {"request_id": str(uuid4())}).status_code == 409
    assert c.get("/api/profile").json()["content"] == doc["baseline"]
    from io import BytesIO

    from pypdf import PdfReader

    pdf = c.get(url + "/export/pdf?version=2")
    assert data["answer"] in PdfReader(BytesIO(pdf.content)).pages[0].extract_text()
    c.post(
        "/api/auth/register",
        json={"email": "other@example.com", "password": "A1!synthetic outsider"},
    )
    assert c.post(path, json=data).status_code == 404
