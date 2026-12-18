from typing import TypedDict
from uuid import UUID, uuid4

from langgraph.graph import END, START, StateGraph
from langsmith import tracing_context
from pydantic import BaseModel, Field

from app.schemas.profile import Fact


class Turn(BaseModel):
    id: UUID = Field(default_factory=uuid4)
    topic: str
    question: str
    answer: str | None
    followup: str | None = None


class Question(BaseModel):
    topic: str
    text: str


class Followup(BaseModel):
    question: str = Field(max_length=180, pattern=r"^[^?]+\?$")


class State(TypedDict, total=False):
    history: list[Turn]
    next: Question | None


TOPICS = {
    "goal": "What kind of role would you like to pursue?",
    "education": "What education, training or independent study would you like to include?",
    "employment": "Which role best shows your experience? Skip this if you have no formal work history.",
    "project": "What project or volunteer activity best shows what you can do?",
    "skill": "Which technical skills or tools have you used?",
    "transfer": "Which transferable skill helped you solve a problem?",
    "achievement": "What changed because of your contribution, even if you have no numbers?",
    "certification": "What certifications or awards have you earned?",
}


def choose(state: State):
    answers = {t.topic: t.answer for t in state["history"]}
    for topic, question in TOPICS.items():
        if topic in answers:
            continue
        if topic == "project" and not answers.get("employment"):
            question = "What did you build, organize or help with at school or in your community?"
        if topic == "transfer" and "chang" in (answers.get("goal") or "").lower():
            question = (
                "Which skills from your previous field would help in your new role?"
            )
        if topic == "achievement" and state["history"][-1].followup:
            question = state["history"][-1].followup
        return {"next": Question(topic=topic, text=question)}
    return {"next": None}


builder = StateGraph(State)
builder.add_node("choose", choose)
builder.add_edge(START, "choose")
builder.add_edge("choose", END)
graph = builder.compile()


def advance(history: list[Turn]) -> Question | None:
    with tracing_context(enabled=False):
        return graph.invoke({"history": history})["next"]


def facts(history: list[Turn]) -> list[Fact]:
    return [
        Fact(
            id=t.id,
            section="skill" if t.topic == "transfer" else t.topic,
            title=t.answer[:180],
            details=t.answer if len(t.answer) > 180 else "",
            source="interview",
            evidence=t.answer,
        )
        for t in history
        if t.answer
    ]
