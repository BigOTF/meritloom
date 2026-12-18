import logging
from uuid import uuid4

import pytest
from sqlalchemy import text

from app.agents.extraction import Label, Labels
from app.services.gateway import Gateway


@pytest.mark.parametrize("entry", ["import", "interview"])
def test_journey(live, monkeypatch, caplog, entry):
    caplog.set_level(logging.INFO)
    c, conn = live
    engine = c.app.state.engine
    c.app.state.engine = None
    assert c.get("/api/ready").status_code == 503
    c.app.state.engine = engine
    assert c.get("/api/ready").status_code == 200
    account = {
        "email": "privatejourney@example.com",
        "password": "A1!hidden fictional password",
    }
    c.post("/api/auth/register", json=account)
    conn.execute(text("INSERT INTO ai_quota SELECT id,current_date,1 FROM users"))
    conn.execute(
        text(
            "INSERT INTO ai_events(id,user_id,provider,model,prompt) SELECT gen_random_uuid(),id,'test','test','test' FROM users"
        )
    )
    conn.execute(
        text("INSERT INTO mail_tokens SELECT 'test',id,'verify',now() FROM users")
    )
    if entry == "import":
        monkeypatch.setattr(
            Gateway,
            "generate",
            lambda *_: Labels(items=[Label(line=0, section="skill")]),
        )
        pasted = c.post(
            "/api/ingest/text",
            content="Synthetic Applicant\nPython",
            headers={"Content-Type": "text/plain"},
        )
        body = c.post("/api/extract", json={**pasted.json(), "provider": "groq"}).json()
        assert "total_batches" not in body
        long_text = "Sample Applicant\n" + "\n".join(f"Project {i}" for i in range(45))
        page = c.post(
            "/api/extract", json={"text": long_text, "provider": "auto", "batch": 2}
        ).json()
        assert page["total_batches"] == 3 and page["facts"][0]["title"] == "Project 40"
    else:
        state = c.get("/api/interview").json()
        while state["question"]:
            cursor = len(state["history"])
            assert cursor < 10
            answer = "Python" if state["question"]["topic"] == "skill" else None
            state = c.post(
                "/api/interview", json={"cursor": cursor, "answer": answer}
            ).json()
        body = {"contact": {"name": "Synthetic Applicant"}, "facts": state["entries"]}
    assert body["facts"][0]["title"] == "Python"
    p = c.post("/api/profile", json=body).json()
    c.post("/api/profile/approve", json={"id": p["id"], "version": 1})
    job = c.post("/api/jobs", json={"description": "Python required."}).json()
    params = {"profile_id": p["id"], "revision": 1}
    assert c.post(f"/api/jobs/{job['id']}/tailor", params=params).status_code == 200
    doc = c.post(
        "/api/documents",
        json={**params, "job_id": job["id"], "request_id": str(uuid4())},
    ).json()
    path = f"/api/documents/{doc['id']}/export/"
    for kind, signature in [("pdf", b"%PDF"), ("docx", b"PK")]:
        response = c.get(path + kind + "?version=1")
        assert response.content.startswith(signature)
        assert "no-store" in response.headers["cache-control"]
        assert response.headers["referrer-policy"] == "no-referrer"
    assert (
        c.post(
            "/api/account/delete", json={"password": account["password"]}
        ).status_code
        == 204
    )
    assert c.get(path + "pdf?version=1").status_code == 401
    assert conn.scalar(text("SELECT count(*) FROM attempts")) == 1  # shared IP budget
    for table in (
        "users",
        "sessions",
        "mail_tokens",
        "profiles",
        "profile_revisions",
        "interviews",
        "jobs",
        "documents",
        "document_versions",
        "ai_events",
        "ai_quota",
        "app_events",
    ):
        assert conn.scalar(text(f"SELECT count(*) FROM {table}")) == 0
    for private in (*account.values(), "Synthetic Applicant", "Python required."):
        assert private not in caplog.text
