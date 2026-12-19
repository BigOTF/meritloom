from typing import Literal
from uuid import UUID, uuid5

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from app.agents.alignment import Alignment, optimize, rescore
from app.agents.drafting import Choice, Suggestion, draft
from app.agents.tailoring import tailor
from app.repositories import documents
from app.repositories.usage import Usage
from app.routes import jobs, tailoring
from app.routes.matching import retrieve
from app.schemas.document import (
    Create,
    Document,
    Edit,
    Mutation,
    Restore,
    Summary,
    VersionInfo,
)
from app.schemas.profile import Fact
from app.security.session import DB, User, throttle
from app.services.gateway import Gateway, permitted
from app.services.glossary import Explanation, Term, lookup

router = APIRouter(prefix="/api/documents")


@router.post("/explain")
def explain(data: Term, user: User, request: Request) -> Explanation:
    key = request.app.state.settings.tavily_api_key
    if key:
        throttle(request, "glossary:" + str(user.id), 20)
    return lookup(data.term, key)


class Generated(Document):
    alignment: Alignment


class TailorRequest(jobs.Submission):
    include_summary: bool = False
    request_id: UUID
    profile_id: UUID
    revision: int = Field(ge=1)


@router.post("/generate", status_code=201)
def generate(data: TailorRequest, user: User, db: DB, request: Request) -> Generated:
    """Save the posting and the validated proposal together, leaving the profile unchanged."""
    try:
        previous = documents.get(db, user.id, data.request_id)
    except HTTPException as exc:
        if exc.status_code != 404:
            raise
    else:
        job = jobs.read_job(previous.job_id, user, db)
        if (
            previous.profile_id,
            previous.revision,
            job.description,
            job.title,
            job.company,
        ) != (
            data.profile_id,
            data.revision,
            data.description,
            data.title,
            data.company,
        ):
            raise HTTPException(409, "Request already used")
        expected, report = optimize(
            job, previous.baseline, previous.proposal, data.include_summary
        )
        if expected != previous.proposal:
            raise HTTPException(409, "Request already used")
        return Generated(**previous.model_dump(), alignment=report)
    submission = jobs.Submission(
        description=data.description,
        title=data.title,
        company=data.company,
        provider=data.provider,
    )
    job = jobs.create(submission, user, db, request)
    result = tailoring.compare(
        job.id, data.revision, data.profile_id, user, db, request, data.provider
    )
    key = Create(
        job_id=job.id,
        profile_id=data.profile_id,
        revision=data.revision,
        request_id=data.request_id,
    )
    name = " · ".join(filter(None, [job.title, job.company])) or "Tailored resume"
    result.proposed, report = optimize(
        job, result.baseline, result.proposed, data.include_summary
    )
    doc = documents.create(db, user.id, key, name, result, tailored=True)
    return Generated(**doc.model_dump(), alignment=report)


class DraftRequest(BaseModel):
    fact_id: UUID
    term: str = Field(min_length=1, max_length=300)
    version: int = Field(ge=1)
    provider: Literal["auto"] | None = None


@router.post("/{doc}/draft")
def suggest(
    doc: UUID, data: DraftRequest, user: User, db: DB, request: Request
) -> Suggestion:
    current = documents.get(db, user.id, doc)
    if current.version != data.version:
        raise HTTPException(409, "Refresh this document.")
    job = jobs.read_job(current.job_id, user, db)
    content = current.body.content
    fact = next((f for f in content.facts if f.id == data.fact_id), None)
    if (
        not fact
        or fact.section not in {"employment", "project", "skill", "achievement"}
        or data.term not in rescore(job, current.baseline, content).missing
    ):
        raise HTTPException(422, "Choose a current entry and missing term.")

    def choose(payload: str) -> Choice:
        gateway = Gateway(request.app.state.settings, Usage(request.app.state.engine))
        return gateway.generate(
            user.id, "gap_draft", payload, permitted(data.provider), Choice
        )

    return draft(fact, data.term, choose if data.provider else None)


class SkillConfirmation(Mutation):
    term: str = Field(min_length=1, max_length=64)


@router.post("/{doc}/skills")
def confirm_skill(doc: UUID, data: SkillConfirmation, user: User, db: DB) -> Generated:
    return record_evidence(doc, data, user, db)


class Evidence(Mutation):
    replace_index: int | None = Field(default=None, ge=0)
    fact_id: UUID
    term: str = Field(min_length=1, max_length=300)
    answer: str = Field(min_length=8, max_length=450, pattern=r"^[^\r\n]+$")


@router.post("/{doc}/evidence")
def answer(doc: UUID, data: Evidence, user: User, db: DB) -> Generated:
    return record_evidence(doc, data, user, db)


def record_evidence(
    doc: UUID, data: Evidence | SkillConfirmation, user: User, db: DB
) -> Generated:
    current = documents.get(db, user.id, doc)
    job = jobs.read_job(current.job_id, user, db)
    body = documents.version_body(db, user.id, doc, data.version)
    before = rescore(job, current.baseline, body.content)
    if data.term not in before.missing:
        raise HTTPException(422, "Choose a missing term.")
    skill = data.term not in before.groups.get("Domain", [])
    if isinstance(data, Evidence):
        add_example(body.content.facts, data)
        checked = rescore(job, current.baseline, body.content)
        if data.term not in checked.strong or not set(before.strong).issubset(
            checked.strong
        ):
            raise HTTPException(
                422, "Use an example with the requested term and keep existing matches."
            )
    elif not skill:
        raise HTTPException(422, "Provide a domain example.")
    if skill:
        add_skill(body.content.facts, doc, data.term)
    report = rescore(job, current.baseline, body.content)
    if data.term not in report.strong:
        raise HTTPException(422, "Could not confirm the term.")
    saved = documents.save(db, user.id, doc, data, body, trusted_skills=True)
    return Generated(**saved.model_dump(), alignment=report)


def add_skill(facts: list[Fact], doc: UUID, term: str) -> None:
    identifier = uuid5(doc, "confirmed-skills")
    row = next((f for f in facts if f.id == identifier and f.section == "skill"), None)
    if row:
        if len(row.details) + len(term) + 2 > 3000:
            raise HTTPException(422, "Skills list full.")
        row.details = ", ".join(filter(None, [row.details, term]))
    elif len(facts) < 150 and not any(f.id == identifier for f in facts):
        index = next(
            (i for i, f in enumerate(facts) if f.section == "skill"), len(facts)
        )
        facts.insert(
            index, Fact(id=identifier, section="skill", title="Skills", details=term)
        )
    else:
        raise HTTPException(422, "No room for another entry.")


def add_example(facts: list[Fact], data: Evidence) -> None:
    fact = next((f for f in facts if f.id == data.fact_id), None)
    if not fact or fact.section not in {
        "employment",
        "project",
        "skill",
        "achievement",
    }:
        raise HTTPException(422, "Choose an existing entry and an open gap.")
    if "[describe what you did and the result]" in data.answer:
        raise HTTPException(422, "Complete the example first.")
    lines = fact.details.splitlines()
    if data.replace_index is not None:
        if data.replace_index >= len(lines):
            raise HTTPException(422, "Unknown line")
        lines[data.replace_index] = data.answer
    else:
        lines.append(data.answer)
    details = "\n".join(lines)
    if len(details) > 3000 or len(data.answer.split()) < 3:
        raise HTTPException(422, "Use one short example.")
    fact.details = details


@router.post("", status_code=201)
def create(data: Create, user: User, db: DB) -> Document:
    ctx = retrieve(data.job_id, user, db)
    if (ctx.profile_id, ctx.revision) != (data.profile_id, data.revision):
        raise HTTPException(409, "Refresh the comparison")
    name = (
        " · ".join(filter(None, [ctx.job.title, ctx.job.company])) or "Untitled resume"
    )
    return documents.create(db, user.id, data, name, tailor(ctx))


@router.get("")
def listing(user: User, db: DB) -> list[Summary]:
    return documents.listing(db, user.id)


@router.get("/{doc}")
def read(doc: UUID, user: User, db: DB) -> Document:
    return documents.get(db, user.id, doc)


@router.put("/{doc}")
def save(doc: UUID, data: Edit, user: User, db: DB) -> Document:
    return documents.save(db, user.id, doc, data, data.body)


@router.get("/{doc}/history")
def history(doc: UUID, user: User, db: DB) -> list[VersionInfo]:
    return documents.history(db, user.id, doc)


@router.post("/{doc}/restore")
def restore(doc: UUID, data: Restore, user: User, db: DB) -> Document:
    return documents.restore(db, user.id, doc, data.target, data)


@router.delete("/{doc}", status_code=204)
def delete(doc: UUID, version: int, user: User, db: DB) -> None:
    documents.remove(db, user.id, doc, version)
