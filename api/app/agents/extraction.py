import re
from collections.abc import Callable, Iterator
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
    items: list[Label] = Field(max_length=150)


class State(TypedDict, total=False):
    lines: list[str]
    labels: list[Label]
    total_batches: int
    facts: list[Fact]


def batches(lines: list[str]) -> Iterator[list[str]]:
    # Leave room for the gateway schema, prompt and numbered prefixes.
    group = []
    size = 0
    for line in lines:
        cost = len(line.encode()) + 6
        if group and (len(group) >= 20 or size + cost > 3600):
            yield group
            group = []
            size = 0
        group.append(line)
        size += cost
    if group:
        yield group


HEADINGS = {
    "employment": r"(?:(?:professional|work|relevant) )?(?:experience|employment|work history)",
    "education": r"education|academic background",
    "project": r"(?:selected |personal )?projects?",
    "skill": r"(?:technical |core |professional )?skills?|technologies|tools",
    "achievement": r"achievements?|awards?|accomplishments?",
    "certification": r"certifications?|certificates?",
    "goal": r"(?:professional )?summary|objective|career goal",
}


def local_labels(payload: str) -> Labels:
    section = None
    items = []
    for index, line in enumerate(payload.splitlines()):
        source = line.partition(": ")[2]
        title, _, rest = source.partition(":")
        heading = next(
            (
                k
                for k, pattern in HEADINGS.items()
                if re.fullmatch(pattern, title.strip(), re.IGNORECASE)
            ),
            None,
        )
        if heading:
            section = heading
            if not rest.strip():
                continue
        if section:
            items.append(Label(line=index, section=section))
    return Labels(items=items)


class Extraction(Content):
    total_batches: int = Field(ge=1, le=16)


def extract(text: str, classify: Callable[[str], Labels]) -> Content:
    page = extract_page(text, classify, None)
    return Content(contact=page.contact, facts=page.facts)


def extract_page(
    text: str, classify: Callable[[str], Labels], batch: int | None
) -> Extraction:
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

    # Split unusually long unbroken lines without rewriting their evidence.
    safe = [
        part
        for line in safe
        for i in range(0, len(line), 880)
        if (part := line[i : i + 880].strip())
    ]

    def label(state: State):
        labels = []
        offset = 0
        if classify is local_labels:
            # Keep the current heading across local batches.
            groups = [state["lines"]]
        else:
            groups = list(batches(state["lines"]))
            if len(groups) > 16:
                raise ValueError("Too many batches")
        if batch is not None and not 0 <= batch < len(groups):
            raise ValueError("Invalid batch")
        for index, group in enumerate(groups):
            if batch is not None and index != batch:
                offset += len(group)
                continue
            payload = "\n".join(f"{i}: {line}" for i, line in enumerate(group))
            for item in classify(payload).items:
                if 0 <= item.line < len(group):
                    labels.append(item.model_copy(update={"line": item.line + offset}))
            offset += len(group)
        return {"labels": labels, "total_batches": len(groups)}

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
    return Extraction(
        contact=contact,
        facts=result["facts"],
        total_batches=result.get("total_batches", 1),
    )
