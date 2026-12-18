from uuid import uuid4

import pytest

from app.agents.jobs import analyze
from app.agents.quality import Flag, Flags, checked_notes, evaluate
from app.routes.jobs import Job
from app.schemas.profile import Contact, Content, Fact


def test_quality():
    text = "Required: JavaScript, Python. SQL preferred."
    job = Job(id=uuid4(), description=text, requirements=analyze(text))
    fact = Fact(id=uuid4(), title="JS", section="skill")
    data = Content(contact=Contact(name="Sample"), facts=[fact])
    report = evaluate(job, data)
    metrics = {s.name: (s.hits, s.total) for s in report.signals}
    assert metrics["Required"] == (1, 2)
    assert metrics["Contact"] == (1, 4)
    assert metrics["Measurable results"] == (0, 0)
    assert report.similarity == pytest.approx(1 / 3**0.5)
    fact.title = "Rust"
    assert evaluate(job, data).similarity == 0
    data.facts = []
    assert evaluate(job, data).similarity is None


def test_notes():
    fact = Fact(
        id=uuid4(), section="project", title="Built the the portal for 30 users"
    )
    flags = Flags(
        items=[Flag(index=0, quote=q, kind="grammar") for q in ["the the", "invented"]]
    )
    assert len(checked_notes(flags, [fact])) == 1
    job = Job(id=uuid4(), description="test", requirements=[])
    report = evaluate(job, Content(contact=Contact(), facts=[fact]))
    assert any(n.fact_id == fact.id for n in report.notes)
    assert next(s for s in report.signals if s.name == "Measurable results").hits == 1
