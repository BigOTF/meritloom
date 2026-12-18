"""Produce a reversible, evidence-linked suggestion without writing profile data."""

import json
import re
from collections.abc import Callable
from typing import TypedDict
from uuid import UUID

from langgraph.graph import END, START, StateGraph
from langsmith import tracing_context
from pydantic import BaseModel, Field

from app.agents.jobs import split
from app.agents.matching import supports
from app.agents.quality import Report, evaluate
from app.repositories.usage import QuotaExceeded
from app.routes.matching import Context
from app.schemas.profile import Content, Fact
from app.services.gateway import Unavailable


class Pick(BaseModel):
    fact_id: UUID
    text: str


class Plan(BaseModel):
    picks: list[Pick] = Field(max_length=5)


class Change(BaseModel):
    fact_id: UUID
    before: str
    after: str
    reason: str
    ai_selected: bool


class Comparison(BaseModel):
    job_id: UUID
    profile_id: UUID
    revision: int
    baseline: Content
    proposed: Content
    changes: list[Change]
    before: Report
    after: Report
    mode: str


class State(TypedDict, total=False):
    plan: Plan
    selected: list[UUID]
    result: Comparison
    mode: str


def wording(fact: Fact) -> str:
    return fact.title if fact.section == "skill" else fact.details or fact.title


def candidate(fact: Fact, terms: list[str]) -> Fact:
    updated = fact.model_copy(deep=True)
    if fact.section == "skill":
        # Only expand standalone, unambiguous technical abbreviations.
        aliases = {
            "js": "JavaScript",
            "postgres": "PostgreSQL",
            "aws": "Amazon Web Services",
        }
        name = aliases.get(fact.title.casefold())
        if name and any(t.casefold() == name.casefold() for t in terms):
            updated.title = f"{name} ({fact.title})"
    if fact.section in {"employment", "project"} and fact.details:
        action = re.fullmatch(
            r"I (built|created|developed|designed|implemented|led|managed|reduced|improved|automated|supported|tested|maintained) (.+)",
            fact.details,
        )
        if len(fact.details.splitlines()) > 1:
            # Move whole source bullets, without changing their words or attribution.
            lines = fact.details.split("\n")

            def relevance(line: str) -> int:
                return sum(term.casefold() in line.casefold() for term in terms)

            updated.details = "\n".join(sorted(lines, key=relevance, reverse=True))
        elif action:
            updated.details = f"{action[1].capitalize()} {action[2]}"
    return updated


def valid(original: Fact, proposal: Fact, terms: list[str]) -> bool:
    return proposal == original or proposal == candidate(original, terms)


def tailor(
    context: Context, suggest: Callable[[str], Plan] | None = None
) -> Comparison:
    job = context.job
    baseline = context.content.model_copy(deep=True)
    by_id = {f.id: f for f in baseline.facts}
    linked = {uid: [] for uid in by_id}
    required = set()
    for link in context.matches:
        req = job.requirements[link.index]
        for uid in link.evidence:
            linked[uid].append(req.term)
            if req.kind == "required":
                required.add(uid)
    # Local requirements may be complete sentences. Rank exact, approved
    # technology mentions without treating them as new required qualifications.
    posting = "\n".join(split(job.description))
    for uid, fact in by_id.items():
        skills = fact.title.split(":", 1)[-1] if fact.section == "skill" else fact.stack
        for raw in skills.split(","):
            term = raw.strip()
            if not 2 <= len(term) <= 60 or term in linked[uid]:
                continue
            if supports(term, fact) and re.search(
                r"(?<![\w+#])" + re.escape(term) + r"(?![\w+#])", posting, re.IGNORECASE
            ):
                linked[uid].append(term)
    ranked = sorted(by_id, key=lambda uid: (uid not in required, -len(linked[uid])))
    options = {
        uid: candidate(by_id[uid], linked[uid])
        for uid in ranked
        if linked[uid]
        and by_id[uid].section in {"employment", "project", "skill", "goal"}
    }

    def propose(state: State):
        fallback = {"plan": Plan(picks=[]), "mode": "Local"}
        if not suggest or not options:
            return fallback
        rows = []
        for uid, f in options.items():
            row = {"fact_id": str(uid), "terms": linked[uid][:3], "text": wording(f)}
            if len(json.dumps([*rows, row]).encode()) <= 3600:
                rows.append(row)
            if len(rows) == 12:
                break
        if rows:
            try:
                return {"plan": suggest(json.dumps(rows)), "mode": "AI-assisted"}
            except (Unavailable, QuotaExceeded, ValueError):
                pass
        return {**fallback, "mode": "Local fallback"}

    def validate(state: State):
        selected = []
        for pick in state["plan"].picks:
            uid = pick.fact_id
            if (
                uid not in options
                or pick.text != wording(options[uid])
                or uid in selected
            ):
                return {"selected": [], "mode": "Local fallback"}
            selected.append(uid)
        return {"selected": selected}

    def compare(state: State):
        selected = state["selected"]
        order = selected + [uid for uid in ranked if uid not in selected]
        result = []
        changes = []
        for i, uid in enumerate(order):
            original = by_id[uid]
            item = options.get(uid, original)
            if not valid(original, item, linked[uid]):
                raise ValueError("Unsupported change")
            result.append(item.model_copy(deep=True))
            if baseline.facts[i].id != uid or item != original or uid in selected:
                reasons = []
                if baseline.facts[i].id != uid:
                    reasons.append(f"Moved to position {i + 1} by job relevance")
                if item.title != original.title:
                    reasons.append("Expanded a matching skill abbreviation")
                if item.details != original.details:
                    reasons.append(
                        "Prioritized relevant bullets"
                        if "\n" in original.details
                        else "Started the bullet with its original action verb"
                    )
                if uid in selected:
                    reasons.append("Selected by AI from approved evidence")
                changes.append(
                    Change(
                        fact_id=uid,
                        before=wording(original),
                        after=wording(item),
                        reason=". ".join(reasons),
                        ai_selected=uid in selected,
                    )
                )
        proposed = Content(contact=baseline.contact.model_copy(deep=True), facts=result)
        return {
            "result": Comparison(
                job_id=job.id,
                profile_id=context.profile_id,
                revision=context.revision,
                baseline=baseline,
                proposed=proposed,
                changes=changes,
                before=evaluate(job, baseline),
                after=evaluate(job, proposed),
                mode=state["mode"],
            )
        }

    graph = StateGraph(State)
    graph.add_node("propose", propose)
    graph.add_node("validate", validate)
    graph.add_node("compare", compare)
    graph.add_edge(START, "propose")
    graph.add_edge("propose", "validate")
    graph.add_edge("validate", "compare")
    graph.add_edge("compare", END)
    with tracing_context(enabled=False):
        return graph.compile().invoke({"mode": "Local"})["result"]
