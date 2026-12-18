from uuid import UUID, uuid4

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from app.agents.matching import Match, match
from app.routes.jobs import Job, read_job
from app.routes.profile import approved, require_profile
from app.schemas.profile import Content, Fact
from app.security.session import DB, User

router = APIRouter(prefix="/api/jobs")


class Context(BaseModel):
    job: Job
    profile_id: UUID
    revision: int
    content: Content
    matches: list[Match]


def retrieve(job_id: UUID, user: User, db: DB) -> Context:
    job = read_job(job_id, user, db)
    profile = require_profile(user, db)
    if not profile.approved_version:
        raise HTTPException(409, "Approve your career profile first")
    content = approved(profile.approved_version, user, db)
    return Context(
        job=job,
        profile_id=profile.id,
        revision=profile.approved_version,
        content=content,
        matches=match(job, content.facts),
    )


@router.get("/{job_id}/match")
def matches(job_id: UUID, user: User, db: DB) -> Context:
    return retrieve(job_id, user, db)


class Answer(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    index: int = Field(ge=0)
    revision: int
    answer: str | None = Field(max_length=1500)


@router.post("/{job_id}/follow-up")
def follow_up(job_id: UUID, data: Answer, user: User, db: DB) -> Fact | None:
    context = retrieve(job_id, user, db)
    if (
        context.revision != data.revision
        or data.index >= len(context.matches)
        or not context.matches[data.index].question
    ):
        raise HTTPException(409, "Refresh matches")
    if not data.answer:
        return None
    return Fact(
        id=uuid4(),
        section="achievement",
        title=data.answer[:180],
        details=data.answer if len(data.answer) > 180 else "",
        source="manual",
    )
