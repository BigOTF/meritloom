from uuid import UUID

from fastapi import APIRouter, HTTPException

from app.agents.tailoring import tailor
from app.repositories import documents
from app.routes.matching import retrieve
from app.schemas.document import Create, Document, Edit, Restore, Summary, VersionInfo
from app.security.session import DB, User

router = APIRouter(prefix="/api/documents")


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
