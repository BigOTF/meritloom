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
    assert update["body"]["content"]["facts"][-1]["details"] == "Frontend: UI"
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
    assert any(
        f["details"] == data["answer"] for f in updated["body"]["content"]["facts"]
    )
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


def test_skill_export_without_database():
    from io import BytesIO

    from pypdf import PdfReader

    from app.schemas.document import Body
    from app.schemas.profile import Contact, Content, Fact
    from app.services.exports import render
    from app.services.skills import add_skill

    doc = uuid4()
    role = Fact(id=uuid4(), section="employment", title="Developer")
    facts = [role]
    add_skill(facts, doc, "GraphQL")
    add_skill(facts, doc, "Rust")
    assert len(facts) == 3 and not role.details
    body = Body(
        content=Content(contact=Contact(name="Example"), facts=facts),
        template="classic",
        rejected=[],
    )
    text = PdfReader(BytesIO(render(body, "pdf"))).pages[0].extract_text()
    assert (
        text.lower().index("skills")
        < text.index("Backend and APIs: GraphQL")
        < text.index("Languages: Rust")
    )


def test_confirm_skills(live):
    c, _ = live
    _, base = seed(
        c, fact={"id": str(uuid4()), "section": "employment", "title": "Engineer"}
    )
    doc = c.post(
        "/api/documents/generate",
        json={
            "description": "GraphQL and Rust required.",
            "request_id": str(uuid4()),
            "profile_id": base["profile_id"],
            "revision": 1,
        },
    ).json()
    url = "/api/documents/" + doc["id"]
    first = {"request_id": str(uuid4()), "version": 1, "term": "GraphQL"}
    assert c.post(url + "/skills", json=first | {"term": "SQL"}).status_code == 422
    for _ in range(2):
        assert c.post(url + "/skills", json=first).json()["version"] == 2
    second = c.post(
        url + "/skills", json={"request_id": str(uuid4()), "version": 2, "term": "Rust"}
    ).json()
    assert second["alignment"]["after"] == 100
    skills = [
        f["details"]
        for f in second["body"]["content"]["facts"]
        if f["section"] == "skill"
    ]
    assert skills == ["Backend and APIs: GraphQL", "Languages: Rust"]
    assert c.get("/api/profile").json()["content"] == doc["baseline"]
    from io import BytesIO

    from pypdf import PdfReader

    assert (
        "Backend and APIs: GraphQL"
        in PdfReader(BytesIO(c.get(url + "/export/pdf?version=3").content))
        .pages[0]
        .extract_text()
    )
    for version, target in [(3, 1), (4, 3)]:
        assert (
            c.post(
                url + "/restore",
                json={"request_id": str(uuid4()), "version": version, "target": target},
            ).status_code
            == 200
        )


def test_legacy_grouping():
    from uuid import uuid5

    from app.schemas.document import Body
    from app.schemas.profile import Contact, Content, Fact
    from app.services.skills import normalize_skills

    doc = uuid4()
    rows = [
        Fact(id=uuid4(), section="skill", title=t)
        for t in ("Frontend: React", "Backend and APIs: Node.js", "Quality: Jest")
    ]
    rows.insert(
        0,
        Fact(
            id=uuid5(doc, "confirmed-skills"),
            section="skill",
            title="Skills",
            details="UI, GraphQL, testing",
        ),
    )
    original = Body(
        content=Content(contact=Contact(), facts=rows), template="classic", rejected=[]
    )
    updated = normalize_skills(original, doc)
    assert [f.title for f in updated.content.facts] == [
        "Frontend: React, UI",
        "Backend and APIs: Node.js, GraphQL",
        "Quality: Jest, testing",
    ]
    assert len(original.content.facts) == 4
