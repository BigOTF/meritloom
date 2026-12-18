from uuid import UUID

from fastapi import APIRouter, HTTPException, Request
from pydantic import Field

from app.agents.alignment import Alignment, optimize, rescore
from app.agents.tailoring import tailor
from app.repositories import documents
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
from app.security.session import DB, User, throttle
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


class Evidence(Mutation):
    fact_id: UUID
    term: str = Field(min_length=1, max_length=300)
    answer: str = Field(min_length=8, max_length=450, pattern=r"^[^\r\n]+$")


@router.post("/{doc}/evidence")
def answer(doc: UUID, data: Evidence, user: User, db: DB) -> Generated:
    current = documents.get(db, user.id, doc)
    job = jobs.read_job(current.job_id, user, db)
    body = documents.version_body(db, user.id, doc, data.version)
    before = rescore(job, current.baseline, body.content)
    fact = next((f for f in body.content.facts if f.id == data.fact_id), None)
    if (
        not fact
        or fact.section not in {"employment", "project", "skill", "achievement"}
        or data.term not in before.missing
    ):
        raise HTTPException(422, "Choose an existing entry and an open gap.")
    details = "\n".join(filter(None, [fact.details, data.answer]))
    if len(details) > 3000 or len(data.answer.split()) < 3:
        raise HTTPException(422, "Use one short example.")
    fact.details = details
    report = rescore(job, current.baseline, body.content)
    if data.term not in report.strong:
        raise HTTPException(422, "Include a confirmed example with the requested term.")
    saved = documents.save(db, user.id, doc, data, body)
    return Generated(**saved.model_dump(), alignment=report)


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
