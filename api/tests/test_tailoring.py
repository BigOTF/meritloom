from uuid import uuid4

import pytest

from app.agents.jobs import analyze
from app.agents.matching import match
from app.agents.tailoring import Pick, Plan, tailor, valid
from app.routes.jobs import Job
from app.routes.matching import Context
from app.schemas.profile import Contact, Content, Fact


def context():
    text = "JavaScript required. Python preferred."
    job = Job(id=uuid4(), description=text, requirements=analyze(text))
    facts = [
        Fact(
            id=uuid4(),
            section="employment",
            title="Developer",
            start="2021",
            details="I built 2 Python tools",
        ),
        Fact(id=uuid4(), section="skill", title="JS"),
    ]
    return Context(
        job=job,
        profile_id=uuid4(),
        revision=1,
        content=Content(contact=Contact(), facts=facts),
        matches=match(job, facts),
    )


@pytest.mark.parametrize(
    "update",
    [
        {"start": "2020"},
        {"title": "Director"},
        {"details": "Led 2 Python tools"},
        {"details": "Built 3 Python tools"},
        {"id": uuid4()},
    ],
)
def test_forgeries(update):
    fact = context().content.facts[0]
    assert not valid(fact, fact.model_copy(update=update), ["Python"])


def test_comparison():
    ctx = context()
    snapshot = ctx.model_dump_json()
    result = tailor(ctx)
    assert ctx.model_dump_json() == snapshot
    assert result.baseline == ctx.content
    assert result.before.version == result.after.version
    assert result.proposed.facts[0].title == "JavaScript (JS)"
    assert result.proposed.facts[1].details == "Built 2 Python tools"
    for uid in [uuid4(), ctx.content.facts[0].id]:
        rejected = tailor(
            ctx,
            lambda _, uid=uid: Plan(
                picks=[Pick(fact_id=uid, text="Managed 10 engineers")]
            ),
        )
        assert rejected.mode == "Local fallback"
        assert rejected.proposed == result.proposed
    fact = ctx.content.facts[0]
    selected = tailor(
        ctx, lambda _: Plan(picks=[Pick(fact_id=fact.id, text="Built 2 Python tools")])
    )
    assert selected.changes[0].ai_selected
    fact.details = "I never used Python"
    assert tailor(ctx).proposed.facts[-1].details == fact.details


def test_comparison_route(live):
    c, _ = live
    c.post(
        "/api/auth/register",
        json={"email": "tailor@example.com", "password": "A1!synthetic test password"},
    )
    ctx = context()
    p = c.post("/api/profile", json=ctx.content.model_dump(mode="json")).json()
    c.post("/api/profile/approve", json={"id": p["id"], "version": 1})
    job = c.post("/api/jobs", json={"description": ctx.job.description}).json()
    path = "/api/jobs/" + job["id"] + "/tailor"
    params = {"revision": 1, "profile_id": p["id"]}
    assert c.post(path, params=params).json()["baseline"] == p["content"]
    assert c.post(path, params=params | {"revision": 2}).status_code == 409
    assert c.get("/api/profile").json()["content"] == p["content"]


def test_role_bullets_keep_words():
    ctx = context()
    role = ctx.content.facts[0]
    role.details = "Designed pages.\nBuilt Python tools."
    updated = tailor(ctx).proposed.facts
    assert (
        next(f for f in updated if f.id == role.id).details
        == "Built Python tools.\nDesigned pages."
    )
    assert role.details.startswith("Designed")


def test_prose_posting_prioritizes_approved_stack():
    ctx = context()
    ctx.job.description = "You will develop user interfaces with React."
    ctx.job.requirements = analyze(ctx.job.description)
    role = ctx.content.facts[0]
    role.stack = "SQL, React"
    role.details = "Created SQL reports.\nBuilt React components."
    ctx.matches = match(ctx.job, ctx.content.facts)
    assert tailor(ctx).proposed.facts[0].details.startswith("Built React")
