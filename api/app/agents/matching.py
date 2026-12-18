import re
from typing import TypedDict
from uuid import UUID

from langgraph.graph import END, START, StateGraph
from langsmith import tracing_context
from pydantic import BaseModel

from app.routes.jobs import Job
from app.schemas.profile import Fact

ALIASES = (
    ("javascript", "js"),
    ("typescript", "ts"),
    ("postgresql", "postgres"),
    ("amazon web services", "aws"),
    ("machine learning", "ml"),
    ("continuous integration", "ci"),
    ("microsoft excel", "excel"),
    ("react.js", "react", "reactjs"),
    ("node.js", "nodejs"),
)
NEGATIVE = re.compile(
    r"\b(no|not|never|without|learning|unfamiliar|aspiring|lack|lacking|planning to|want to)\b",
    re.IGNORECASE,
)


def terms(term: str) -> tuple[str, ...]:
    value = term.strip().casefold()
    return next((group for group in ALIASES if value in group), (value,))


def supports(term: str, fact: Fact) -> bool:
    if fact.section == "goal":
        return False
    pattern = r"(?<![\w+#])(?:" + "|".join(map(re.escape, terms(term))) + r")(?![\w+#])"
    for clause in re.split(
        r"[;\n]|\.\s+", fact.title + "\n" + fact.details + "\n" + fact.stack
    ):
        if not NEGATIVE.search(clause) and re.search(pattern, clause, re.IGNORECASE):
            return True
    return False


class Match(BaseModel):
    index: int
    evidence: list[UUID]
    question: str | None


class State(TypedDict, total=False):
    links: list[list[UUID]]
    matches: list[Match]


def match(job: Job, facts: list[Fact]) -> list[Match]:
    def link(state: State):
        return {
            "links": [
                [f.id for f in facts if supports(req.term, f)]
                for req in job.requirements
            ]
        }

    def ask(state: State):
        matches = []
        for index, ids in enumerate(state["links"]):
            req = job.requirements[index]
            question = None
            if not ids and req.kind != "keyword":
                question = f"What example, if any, can you share for “{req.term}”? Include your role or outcome."
            matches.append(Match(index=index, evidence=ids, question=question))
        return {"matches": matches}

    builder = StateGraph(State)
    builder.add_node("link", link)
    builder.add_node("ask", ask)
    builder.add_edge(START, "link")
    builder.add_edge("link", "ask")
    builder.add_edge("ask", END)
    with tracing_context(enabled=False):
        return builder.compile().invoke({"links": []})["matches"]
