import re
from collections.abc import Callable
from typing import Literal, TypedDict
from uuid import uuid4

from langgraph.graph import END, START, StateGraph
from langsmith import tracing_context
from pydantic import BaseModel, Field, ValidationError

from app.schemas.profile import Contact, Content, Fact


class Label(BaseModel):
    line: int
    section: Literal[
        "employment",
        "education",
        "project",
        "certification",
        "skill",
        "achievement",
        "goal",
    ]


class Labels(BaseModel):
    items: list[Label] = Field(max_length=60)


class State(TypedDict, total=False):
    lines: list[str]
    labels: list[Label]
    facts: list[Fact]


def extract(text: str, classify: Callable[[str], Labels]) -> Content:
    lines = [s.strip() for s in text.splitlines() if s.strip()]
    email = re.search(r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}", text)
    phone = re.search(r"(?<!\w)\+?\d[\d ().-]{8,}\d(?!\w)", text)
    first = lines[0] if lines else ""
    name = (
        first
        if re.fullmatch(r"[^\d@,:|]{2,60}", first) and len(first.split()) in range(2, 5)
        else ""
    )
    try:
        contact = Contact(
            name=name,
            email=email[0] if email else None,
            phone=phone[0] if phone and len(phone[0]) < 45 else "",
        )
    except ValidationError:
        contact = Contact(name=name)
    safe = [
        s
        for s in lines
        if s != name
        and not re.search(
            r"@|https?://|\+?\d[\d ().-]{8,}\d|ignore .*instructions|system prompt|^address:",
            s,
            re.IGNORECASE,
        )
    ]

    def label(state: State):
        return {
            "labels": classify(
                "\n".join(f"{i}: {s}" for i, s in enumerate(state["lines"]))
            ).items
        }

    def verify(state: State):
        seen = set()
        facts = []
        for item in state["labels"]:
            if not 0 <= item.line < len(safe) or item.line in seen:
                continue
            seen.add(item.line)
            source = safe[item.line]
            if len(source) > 3000:
                continue
            facts.append(
                Fact(
                    id=uuid4(),
                    section=item.section,
                    title=source[:180],
                    details=source if len(source) > 180 else "",
                    source="resume",
                    evidence=source,
                )
            )
        return {"facts": facts}

    graph = StateGraph(State)
    graph.add_node("classify", label)
    graph.add_node("verify", verify)
    graph.add_edge(START, "classify")
    graph.add_edge("classify", "verify")
    graph.add_edge("verify", END)
    with tracing_context(enabled=False):
        result = graph.compile().invoke({"lines": safe}) if safe else {"facts": []}
    return Content(contact=contact, facts=result["facts"])
