from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, TypeAdapter
from sqlalchemy import text

from app.agents.interview import Followup, Question, Turn, advance, facts
from app.repositories.usage import QuotaExceeded, Usage
from app.schemas.profile import Fact
from app.security.session import DB, User
from app.services.gateway import Gateway, Unavailable, permitted

router = APIRouter(prefix="/api/interview")
turns = TypeAdapter(list[Turn])


class Answer(BaseModel):
    cursor: int
    answer: str | None = Field(max_length=1500)
    provider: Literal["groq", "gemini", "auto"] | None = None


class Progress(BaseModel):
    history: list[Turn]
    question: Question | None
    entries: list[Fact]


def progress(history):
    return Progress(history=history, question=advance(history), entries=facts(history))


@router.get("")
def resume(user: User, db: DB) -> Progress:
    history = db.scalar(
        text("SELECT history FROM interviews WHERE user_id=:uid"), {"uid": user.id}
    )
    return progress(turns.validate_python(history or []))


@router.post("")
def reply(data: Answer, user: User, db: DB, request: Request) -> Progress:
    previous = resume(user, db)
    q = previous.question
    if not q or data.cursor != len(previous.history):
        raise HTTPException(409, "Refresh to resume")
    answer = (data.answer or "").strip() or None
    history = previous.history + [Turn(topic=q.topic, question=q.text, answer=answer)]
    row = db.scalar(
        text("""INSERT INTO interviews VALUES (:uid, CAST(:history AS jsonb))
    ON CONFLICT(user_id) DO UPDATE SET history=excluded.history
    WHERE jsonb_array_length(interviews.history)=:cursor RETURNING user_id"""),
        {
            "uid": user.id,
            "history": turns.dump_json(history).decode(),
            "cursor": data.cursor,
        },
    )
    if not row:
        raise HTTPException(409, "Refresh to resume")
    result = progress(history)
    if (
        data.provider
        and answer
        and result.question
        and result.question.topic == "achievement"
    ):
        gateway = Gateway(request.app.state.settings, Usage(request.app.state.engine))
        try:
            result.question.text = gateway.generate(
                user.id, "interview", answer, permitted(data.provider), Followup
            ).question
            history[-1].followup = result.question.text
            db.execute(
                text(
                    "UPDATE interviews SET history=CAST(:history AS jsonb) WHERE user_id=:uid"
                ),
                {"history": turns.dump_json(history).decode(), "uid": user.id},
            )
        except (QuotaExceeded, Unavailable, ValueError):
            pass
    return result
