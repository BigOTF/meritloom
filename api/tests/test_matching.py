from uuid import uuid4

from app.agents.jobs import analyze
from app.agents.matching import match, supports
from app.routes.jobs import Job
from app.schemas.profile import Fact


def test_aliases():
    fact = Fact(id=uuid4(), section="skill", title="JavaScript and Postgres")
    assert supports("JS", fact) and supports("PostgreSQL", fact)
    assert not supports("Java", fact)
    for title in ("Learning JS", "No experience with JS", "I never used JS"):
        assert not supports("JavaScript", fact.model_copy(update={"title": title}))
    assert not supports("JS", fact.model_copy(update={"section": "goal"}))
    job = Job(
        id=uuid4(), description="SQL required", requirements=analyze("SQL required")
    )
    assert "SQL" in match(job, [fact])[0].question


def test_approved_only(live):
    c, _ = live
    c.post(
        "/api/auth/register",
        json={"email": "match@example.com", "password": "A1!synthetic match test"},
    )
    content = {
        "contact": {},
        "facts": [{"id": str(uuid4()), "section": "skill", "title": "JS"}],
    }
    profile = c.post("/api/profile", json=content).json()
    ref = {"id": profile["id"], "version": 1}
    job = c.post(
        "/api/jobs", json={"description": "JavaScript required. Python preferred."}
    ).json()
    base = "/api/jobs/" + job["id"]
    assert c.get(base + "/match").status_code == 409
    c.post("/api/profile/approve", json=ref)
    content["facts"][0]["title"] = "Python"
    c.put("/api/profile", json=ref | {"content": content})
    matches = c.get(base + "/match").json()["matches"]
    assert matches[0]["evidence"] and not matches[1]["evidence"]
    path = base + "/follow-up"
    data = {"revision": 1, "index": 1, "answer": None}
    assert c.post(path, json=data).json() is None
    assert c.post(path, json=data | {"revision": 2}).status_code == 409
    assert (
        c.post(path, json=data | {"answer": "Used Python"}).json()["title"]
        == "Used Python"
    )
    assert c.get("/api/profile").json()["version"] == 2
