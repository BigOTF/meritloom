import re
from collections.abc import Callable
from typing import Literal, TypedDict

from langgraph.graph import END, START, StateGraph
from langsmith import tracing_context
from pydantic import BaseModel, Field

Kind = Literal["required", "preferred", "responsibility", "experience", "keyword"]


class Item(BaseModel):
    line: int
    kind: Kind
    term: str = Field(min_length=1, max_length=300)


class Suggestions(BaseModel):
    items: list[Item] = Field(max_length=70)


class Requirement(Item):
    excerpt: str


class State(TypedDict, total=False):
    lines: list[str]
    items: list[Item]
    verified: list[Requirement]


def split(description: str) -> list[str]:
    chunks = re.split(r"[;\n]+|(?<=[.!?])\s+", description)
    return [
        s.strip(" •-*\t")
        for s in chunks
        if s.strip(" •-*\t")
        and not re.search(
            r"ignore (?:all |previous |prior )*instructions|system prompt|as an ai|reveal .*secret|not required|no .+ needed",
            s,
            re.IGNORECASE,
        )
    ]


def rules(lines: list[str]) -> list[Item]:
    result = []
    group = "keyword"
    for i, line in enumerate(lines):
        if re.search(
            r"prefer|nice to have|bonus|a plus|desirable", line, re.IGNORECASE
        ):
            kind = "preferred"
        elif re.search(
            r"required|must|requirements|essential|mandatory", line, re.IGNORECASE
        ):
            kind = "required"
        elif re.search(
            r"responsibilit|duties|^(build|design|lead|manage|maintain|develop|deliver)\b",
            line,
            re.IGNORECASE,
        ):
            kind = "responsibility"
        else:
            kind = group
        text = re.sub(
            r"^(required skills|preferred skills|skills|requirements|responsibilities|duties|essential|preferred|required|nice to have|must have)\s*:\s*",
            "",
            line,
            flags=re.IGNORECASE,
        )
        if not text or line.lower() in {
            "requirements",
            "responsibilities",
            "preferred skills",
            "required skills",
        }:
            group = kind
            continue
        for term in re.split(r",|\s+and\s+", text, flags=re.IGNORECASE):
            term = re.sub(
                r"\s+(?:is |are )?(?:required|preferred|a plus|mandatory)$",
                "",
                term.strip(" ."),
                flags=re.IGNORECASE,
            )
            if term and len(term) <= 300:
                label = (
                    "experience"
                    if re.search(r"\d+\+?\s*years?", term, re.IGNORECASE)
                    else kind
                )
                result.append(Item(line=i, term=term, kind=label))
    return result


def analyze(
    description: str, classify: Callable[[str], Suggestions] | None = None
) -> list[Requirement]:
    def propose(state: State):
        lines = state["lines"]
        if classify and lines:
            return {
                "items": classify(
                    "\n".join(f"{i}: {s}" for i, s in enumerate(lines))
                ).items
            }
        return {"items": rules(lines)}

    def check(state: State):
        seen = set()
        accepted = []
        for item in state["items"]:
            if not 0 <= item.line < len(state["lines"]):
                continue
            line = state["lines"][item.line]
            key = (item.kind, item.term.casefold())
            if (
                key in seen
                or not item.term.strip()
                or not re.search(r"(?<!\w)" + re.escape(item.term) + r"(?!\w)", line)
            ):
                continue
            seen.add(key)
            accepted.append(Requirement(**item.model_dump(), excerpt=line))
        return {"verified": accepted[:70]}

    graph = StateGraph(State)
    graph.add_node("propose", propose)
    graph.add_node("check", check)
    graph.add_edge(START, "propose")
    graph.add_edge("propose", "check")
    graph.add_edge("check", END)
    with tracing_context(enabled=False):
        return graph.compile().invoke({"lines": split(description)})["verified"]
