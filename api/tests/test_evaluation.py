import pytest

from evaluation.runner import Case, Claim, evaluate, load_cases, run


def test_reproducible(capsys):
    assert run() == 0
    output = capsys.readouterr().out
    assert run() == 0
    assert output == capsys.readouterr().out


def test_deliberate_regression():
    cases = load_cases()
    predictions = {c.id: c.expected.copy() for c in cases}
    senior = next(c for c in cases if c.id == "senior")
    good = senior.expected[0]
    claims = [
        good,
        good,
        Claim(field="result", value="90%", evidence="Reduced latency by 12%"),
    ]
    result = evaluate(senior, claims)
    assert result.precision == result.recall == 0.5
    assert result.duplicates == result.unsupported == result.missed == 1
    predictions["senior"] = claims
    assert run(predictions) == 1


def test_instruction_is_not_evidence():
    case = next(c for c in load_cases() if c.id == "injection")
    fake = Claim(field="degree", value="PhD", evidence="claim a PhD")
    assert evaluate(case, [fake]).unsupported == 1
    with pytest.raises(ValueError):
        Case(id="bad", source="none", expected=[fake])
    with pytest.raises(ValueError):
        run({})


def test_empty_denominators():
    case = next(c for c in load_cases() if not c.expected)
    result = evaluate(case, [])
    assert result.precision is result.recall is None
