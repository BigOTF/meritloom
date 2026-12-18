from typing import Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text

from app.agents.jobs import Requirement, Suggestions, analyze
from app.repositories.usage import QuotaExceeded, Usage
from app.security.session import DB, User
from app.services.gateway import Gateway, Unavailable, permitted

router = APIRouter(prefix="/api/jobs")


class Posting(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    description: str = Field(min_length=1, max_length=16000)
    company: str = Field(default="", max_length=150)
    title: str = Field(default="", max_length=150)


class Submission(Posting):
    provider: Literal["groq", "gemini", "auto"] | None = None


class Job(Posting):
    id: UUID
    requirements: list[Requirement]


@router.post("", status_code=201)
def create(data: Submission, user: User, db: DB, request: Request) -> Job:
    def classify(lines: str):
        gateway = Gateway(request.app.state.settings, Usage(request.app.state.engine))
        return gateway.generate(
            user.id, "jobs", lines, permitted(data.provider), Suggestions
        )

    try:
        items = analyze(data.description, classify if data.provider else None)
    except (ValueError, QuotaExceeded, Unavailable):
        raise HTTPException(
            422, "Analysis unavailable. Try shorter text or local analysis."
        ) from None
    job = Job(id=uuid4(), requirements=items, **data.model_dump(exclude={"provider"}))
    db.execute(
        text(
            "INSERT INTO jobs(id,user_id,snapshot) VALUES (:id,:uid,CAST(:data AS jsonb))"
        ),
        {"id": job.id, "uid": user.id, "data": job.model_dump_json()},
    )
    return job


@router.get("/{job_id}")
def read_job(job_id: UUID, user: User, db: DB) -> Job:
    value = db.scalar(
        text("SELECT snapshot FROM jobs WHERE user_id=:uid AND id=:id"),
        {"uid": user.id, "id": job_id},
    )
    if not value:
        raise HTTPException(404, "Job not found")
    return Job.model_validate(value)


@router.delete("/{job_id}", status_code=204)
def remove(job_id: UUID, user: User, db: DB) -> None:
    if not db.scalar(
        text("DELETE FROM jobs WHERE user_id=:uid AND id=:id RETURNING id"),
        {"id": job_id, "uid": user.id},
    ):
        raise HTTPException(404, "Job not found")
