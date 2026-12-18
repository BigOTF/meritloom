from datetime import datetime
from typing import Literal, Self
from uuid import UUID

from pydantic import Field, model_validator

from app.schemas.profile import Content, Strict


class Create(Strict):
    job_id: UUID
    profile_id: UUID
    revision: int
    request_id: UUID


class Body(Strict):
    content: Content
    template: Literal["classic", "modern"]
    rejected: list[UUID] = Field(max_length=150)


class Mutation(Strict):
    version: int = Field(ge=1)
    request_id: UUID


class Edit(Mutation):
    body: Body


class Restore(Mutation):
    target: int = Field(ge=1)


class Summary(Strict):
    id: UUID
    name: str
    job_id: UUID
    version: int
    updated_at: datetime


class Document(Summary):
    profile_id: UUID
    revision: int
    baseline: Content
    proposal: Content
    body: Body

    @model_validator(mode="after")
    def check_sources(self) -> Self:
        ids = {f.id for f in self.baseline.facts}
        if not set(self.body.rejected) <= ids:
            raise ValueError("Unknown decision")
        return self


class VersionInfo(Strict):
    version: int
    created_at: datetime
