import re
from math import sqrt
from typing import Literal, TypedDict
from uuid import UUID

from langgraph.graph import END, START, StateGraph
from langsmith import tracing_context
from pydantic import BaseModel, Field

from app.agents.matching import ALIASES, Match, match
from app.routes.jobs import Job
from app.schemas.profile import Content, Fact


class Signal(BaseModel):
    name: str
    hits: int
    total: int
    rule: str


class Note(BaseModel):
    fact_id: UUID | None
    evidence: str
    advice: str


class Flag(BaseModel):
    index: int
    quote: str = Field(min_length=1, max_length=160)
    kind: Literal["grammar", "clarity"]


class Flags(BaseModel):
    items: list[Flag] = Field(max_length=12)


class Report(BaseModel):
    version: str
    signals: list[Signal]
    similarity: float | None
    shared: list[str]
    concept_counts: tuple[int, int]
    matches: list[Match]
    notes: list[Note]


def concepts(value: str) -> set[str]:
    value = value.casefold()
    for group in (
        *ALIASES,
        ("build", "built", "develop", "developed", "create", "created"),
        ("lead", "led", "managed", "manage"),
        ("automate", "automated", "automation"),
    ):
        for variant in group:
            value = re.sub(
                r"(?<!\w)" + re.escape(variant) + r"(?!\w)",
                group[0].replace(" ", "_"),
                value,
            )
    return set(re.findall(r"\b\w+[+#]*", value)) - {
        "a",
        "an",
        "the",
        "for",
        "of",
        "in",
        "to",
        "on",
        "with",
        "and",
        "or",
        "is",
        "at",
        "from",
        "required",
        "preferred",
        "experience",
    }


def writing(f: Fact) -> str:
    return f.details or f.title


def checked_notes(flags: Flags, facts: list[Fact]) -> list[Note]:
    return [
        Note(
            fact_id=facts[x.index].id,
            evidence=x.quote,
            advice=f"AI review: check {x.kind} in this phrase.",
        )
        for x in flags.items
        if 0 <= x.index < len(facts)
        and x.quote.strip()
        and x.quote in writing(facts[x.index])
    ]


def measure(job: Job, content: Content, links: list[Match]) -> Report:
    signals = []
    notes = []
    facts = [f for f in content.facts if f.section != "goal"]
    for kind in ("required", "preferred", "experience", "responsibility", "keyword"):
        subset = [m for m in links if job.requirements[m.index].kind == kind]
        signals.append(
            Signal(
                name=kind.capitalize(),
                hits=sum(bool(m.evidence) for m in subset),
                total=len(subset),
                rule="Terms with exact or alias evidence divided by listed terms in this category. Experience wording does not verify tenure.",
            )
        )
    contact = content.contact.model_dump(include={"name", "email", "phone", "location"})
    missing = [k for k, v in contact.items() if not v]
    signals.append(
        Signal(
            name="Contact",
            hits=4 - len(missing),
            total=4,
            rule="Present fields among name, email, phone and location.",
        )
    )
    if missing:
        notes.append(
            Note(
                fact_id=None,
                evidence=", ".join(missing),
                advice="Consider adding missing contact fields if appropriate.",
            )
        )
    sections = {f.section for f in facts}
    structure = [
        bool(content.contact.name),
        bool(sections & {"employment", "project", "education"}),
        "skill" in sections,
    ]
    signals.append(
        Signal(
            name="Structure",
            hits=sum(structure),
            total=3,
            rule="One check each for name, work/project/education and a skills section.",
        )
    )
    bullets = [
        f for f in facts if f.section in ("achievement", "employment", "project")
    ]
    seen = set()
    unique = short = quantified = 0
    for f in bullets:
        phrase = writing(f)
        normalized = " ".join(phrase.casefold().split())

        def note(message: str, fact_id=f.id, excerpt=phrase[:160]):
            notes.append(Note(fact_id=fact_id, evidence=excerpt, advice=message))

        if normalized in seen:
            note("Remove this repeated entry if it adds no context.")
        else:
            unique += 1
            seen.add(normalized)
        if len(phrase.split()) <= 35:
            short += 1
        else:
            note("Split this long entry into shorter statements.")
        if re.search(
            r"\b\d+(?:\.\d+)?(?:%|x\b|\s+(?:users|hours|days|clients|people|projects|teams|customers)\b)",
            phrase,
            re.IGNORECASE,
        ):
            quantified += 1
        else:
            note("If known, include a verifiable result or scale.")
        if (
            re.match(
                r"(worked on|responsible for|helped with|assisted with)\b",
                phrase,
                re.IGNORECASE,
            )
            or len(phrase.split()) < 3
        ):
            note("Clarify the action you personally took.")
        if re.search(r"\b(\w+)\s+\1\b|[!?]{2,}", phrase, re.IGNORECASE):
            note("Check repeated words or punctuation.")
    for label, n, rule in [
        ("Readability", short, "Entries of at most 35 words"),
        ("Distinct wording", unique, "Unique case-folded entries"),
        (
            "Measurable results",
            quantified,
            "Entries with a percentage, multiplier or recognized count unit",
        ),
    ]:
        signals.append(
            Signal(
                name=label,
                hits=n,
                total=len(bullets),
                rule=rule
                + " among employment, project and achievement entries. Uses details or falls back to title.",
            )
        )
    unsafe = [f for f in facts if re.search(r"\t|[│┃]|\|.*\|", f.title + f.details)]
    signals.append(
        Signal(
            name="Plain text",
            hits=len(facts) - len(unsafe),
            total=len(facts),
            rule="Non-goal entries without tabs or table-like separators. Export layout is untested.",
        )
    )
    for f in unsafe:
        notes.append(
            Note(
                fact_id=f.id,
                evidence=f.title,
                advice="Replace table separators with plain text.",
            )
        )
    left = concepts(" ".join(r.term for r in job.requirements))
    right = concepts(" ".join(f.title + " " + f.details + " " + f.stack for f in facts))
    shared = sorted(left & right)
    score = len(shared) / sqrt(len(left) * len(right)) if left and right else None
    return Report(
        version="quality.v1",
        signals=signals,
        similarity=score,
        shared=shared,
        concept_counts=(len(left), len(right)),
        matches=links,
        notes=notes,
    )


class State(TypedDict, total=False):
    links: list[Match]
    report: Report


def evaluate(job: Job, content: Content) -> Report:
    graph = StateGraph(State)
    graph.add_node("match", lambda state: {"links": match(job, content.facts)})
    graph.add_node(
        "measure", lambda state: {"report": measure(job, content, state["links"])}
    )
    graph.add_edge(START, "match")
    graph.add_edge("match", "measure")
    graph.add_edge("measure", END)
    with tracing_context(enabled=False):
        return graph.compile().invoke({"links": []})["report"]
