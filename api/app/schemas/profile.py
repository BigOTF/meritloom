import re
from typing import Annotated, Any, Literal, Self
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, model_validator


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


Short = Annotated[str, Field(max_length=180)]
Date = Annotated[str, Field(pattern=r"^[12][0-9]{3}(-(0[1-9]|1[0-2]))?$")]


WebLink = Annotated[
    str,
    Field(
        max_length=500,
        pattern=r"(?i)^(?:$|(?:https?://)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[/?#][^\s<>]*)?)$",
    ),
]


class Contact(Strict):
    name: Short = ""
    email: EmailStr | None = None
    phone: Short = ""
    location: Short = ""
    github: WebLink = ""
    linkedin: WebLink = ""
    website: WebLink = ""


class Fact(Strict):
    id: UUID
    section: Literal[
        "education",
        "employment",
        "project",
        "certification",
        "skill",
        "achievement",
        "goal",
    ]
    title: Short = Field(min_length=1)
    organization: Short = ""
    url: WebLink = ""
    degree: Short = ""
    stack: str = Field(default="", max_length=500)
    start: Date | None = None
    end: Date | Literal["Present"] | None = None
    details: str = Field(default="", max_length=3000)
    source: Literal["manual", "resume", "interview"] = "manual"
    evidence: str | None = Field(default=None, max_length=3000)

    @model_validator(mode="before")
    @classmethod
    def split_education(cls, value: Any) -> Any:
        if not isinstance(value, dict) or value.get("section") != "education":
            return value
        if any(value.get(k) for k in ("organization", "degree", "start", "end")):
            return value
        title = value.get("title")
        if not isinstance(title, str):
            return value
        match = re.fullmatch(
            r"([^|]+)\|([^|]+)\|\s*([12]\d{3})\s*[-–—]\s*([12]\d{3})\s*", title
        )
        if not match:
            return value
        program, school, start, end = (part.strip() for part in match.groups())
        degree, sep, name = program.partition(",")
        if not program or not school or start > end:
            return value
        return dict(
            value,
            title=name.strip() or program,
            degree=degree.strip() if sep and name.strip() else "",
            organization=school,
            start=start,
            end=end,
        )

    @model_validator(mode="after")
    def dates(self) -> Self:
        if self.url and self.section != "project":
            raise ValueError("Only projects have links")
        if self.end == "Present":
            if self.section != "employment":
                raise ValueError("Only employment can be current")
            return self
        if not self.start or not self.end:
            return self
        earliest = self.start + "-01" if len(self.start) == 4 else self.start
        latest = self.end + "-12" if len(self.end) == 4 else self.end
        if earliest > latest:
            raise ValueError("Start must precede end")
        return self


class Content(Strict):
    contact: Contact
    facts: list[Fact] = Field(max_length=150)

    @model_validator(mode="after")
    def unique_ids(self) -> Self:
        if len({fact.id for fact in self.facts}) != len(self.facts):
            raise ValueError("Duplicate fact")
        return self


class Version(Strict):
    id: UUID
    version: int = Field(ge=1)


class Profile(Version):
    content: Content
    approved_version: int | None


class Draft(Version):
    content: Content
