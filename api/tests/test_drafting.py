from uuid import uuid4

from app.agents.drafting import Choice, draft
from app.schemas.profile import Fact


def test_constrained_pick():
    f = Fact(
        id=uuid4(),
        section="employment",
        title="Developer",
        details="Built forms.\nDesigned user interfaces for checkout.",
    )
    suggestion = draft(f, "UI", lambda _: Choice(index=1))
    assert suggestion.assisted and suggestion.replace_index == 1
    assert suggestion.text == "Designed user interfaces (UI) for checkout."
    assert draft(f, "UI", lambda _: Choice(index=11)).text == "Built UI forms."
    assert "UI" not in f.details


def test_no_invented_skill():
    f = Fact(
        id=uuid4(),
        section="project",
        title="App",
        details="Never designed user interfaces.",
    )
    for term in ["UI", "SQL"]:
        result = draft(f, term, lambda _: Choice(index=0))
        assert result.replace_index is None and "[" in result.text
