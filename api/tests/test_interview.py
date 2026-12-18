from app.agents.interview import Turn, advance, facts


def test_adaptive():
    history = []
    while question := advance(history):
        assert len(history) < 9
        if question.topic == "project":
            assert "community" in question.text
        history.append(
            Turn(
                topic=question.topic,
                question=question.text,
                answer="Python" if question.topic == "skill" else None,
            )
        )
    assert [f.title for f in facts(history)] == ["Python"]


def test_resume(live):
    client, _ = live
    client.post(
        "/api/auth/register",
        json={"email": "interview@example.com", "password": "A1!fictional passphrase"},
    )
    payload = {"cursor": 0, "answer": "Designer"}
    assert client.post("/api/interview", json=payload).status_code == 200
    assert client.post("/api/interview", json=payload).status_code == 409
    assert client.get("/api/interview").json()["entries"][0]["title"] == "Designer"
    assert client.get("/api/profile").json() is None
