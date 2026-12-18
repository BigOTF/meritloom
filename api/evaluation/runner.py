"""Offline regression checks. Only curated synthetic inputs belong here."""

import sys
from pathlib import Path
from typing import Self

from pydantic import BaseModel, ConfigDict, TypeAdapter, model_validator


class Claim(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid", str_min_length=1)
    field: str
    value: str
    evidence: str


class Case(BaseModel):
    id: str
    source: str
    expected: list[Claim]

    @model_validator(mode="after")
    def validate_labels(self) -> Self:
        if len(set(self.expected)) != len(self.expected) or any(
            c.evidence not in self.source or c.value not in c.evidence
            for c in self.expected
        ):
            raise ValueError("Invalid gold evidence")
        return self


def load_cases() -> list[Case]:
    cases = TypeAdapter(list[Case]).validate_json(
        Path(__file__).with_name("cases.json").read_bytes()
    )
    if not cases or len({case.id for case in cases}) != len(cases):
        raise ValueError("Expected distinct test cases")
    return cases


class Metrics(BaseModel):
    correct: int
    unsupported: int
    missed: int
    duplicates: int
    precision: float | None
    recall: float | None


def evaluate(case: Case, claims: list[Claim]) -> Metrics:
    expected = set(case.expected)
    actual = set(claims)
    hits = len(expected & actual)
    return Metrics(
        correct=hits,
        unsupported=len(actual - expected),
        missed=len(expected - actual),
        duplicates=len(claims) - len(actual),
        precision=hits / len(actual) if actual else None,
        recall=hits / len(expected) if expected else None,
    )


def run(predictions: dict[str, list[Claim]] | None = None) -> int:
    cases = load_cases()
    if predictions is not None and set(predictions) != {c.id for c in cases}:
        raise ValueError("Provide one prediction list per case")
    failed = False
    for case in cases:
        claims = case.expected if predictions is None else predictions[case.id]
        result = evaluate(case, claims)
        print(case.id, result.model_dump_json())
        failed |= bool(result.unsupported or result.missed or result.duplicates)
    return int(failed)


if __name__ == "__main__":
    if len(sys.argv) == 1:
        print("Gold self-check only. No model evaluated.")
        sys.exit(run())
    try:
        predictions = TypeAdapter(dict[str, list[Claim]]).validate_json(
            Path(sys.argv[1]).read_bytes()
        )
        sys.exit(run(predictions))
    except (ValueError, OSError):
        sys.exit("Invalid synthetic predictions file or case IDs.")
