from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.agents.tailoring import Comparison
from app.schemas.document import Body, Create, Document, Mutation, Summary, VersionInfo
from app.services.skills import normalize_skills


def get(db: Session, owner: UUID, doc: UUID, lock: bool = False) -> Document:
    row = (
        db.execute(
            text(
                """SELECT d.id,d.name,d.version,d.updated_at,d.profile_id,d.revision,d.job_id,
    d.baseline,d.proposal,v.payload AS body FROM documents d JOIN document_versions v
    ON v.document_id=d.id AND v.version=d.version WHERE d.id=:id AND d.user_id=:owner"""
                + (" FOR UPDATE OF d" if lock else "")
            ),
            {"id": doc, "owner": owner},
        )
        .mappings()
        .first()
    )
    if not row:
        raise HTTPException(404, "Resume not found")
    result = Document(**row)
    result.body = normalize_skills(result.body, doc)
    return result


def listing(db: Session, owner: UUID) -> list[Summary]:
    rows = db.execute(
        text(
            "SELECT id,name,version,updated_at,job_id FROM documents WHERE user_id=:owner ORDER BY updated_at DESC"
        ),
        {"owner": owner},
    )
    return [Summary(**r) for r in rows.mappings()]


def history(db: Session, owner: UUID, doc: UUID) -> list[VersionInfo]:
    rows = db.execute(
        text("""SELECT v.version,v.created_at FROM document_versions v JOIN documents d ON d.id=v.document_id
    WHERE d.id=:id AND d.user_id=:owner ORDER BY version DESC"""),
        {"id": doc, "owner": owner},
    )
    return [VersionInfo(**r) for r in rows.mappings()]


def append(db: Session, doc: UUID, version: int, key: UUID, body: Body):
    db.execute(
        text("""INSERT INTO document_versions(document_id,version,request_id,payload)
    VALUES (:id,:version,:key,CAST(:payload AS jsonb))"""),
        {"id": doc, "version": version, "key": key, "payload": body.model_dump_json()},
    )


def create(
    db: Session,
    owner: UUID,
    data: Create,
    name: str,
    result: Comparison,
    *,
    tailored: bool = False,
) -> Document:
    inserted = db.scalar(
        text("""INSERT INTO documents(id,user_id,profile_id,revision,job_id,name,baseline,proposal)
    VALUES(:id,:owner,:profile,:revision,:job,:name,CAST(:baseline AS jsonb),CAST(:proposal AS jsonb))
    ON CONFLICT DO NOTHING RETURNING id"""),
        {
            "id": data.request_id,
            "owner": owner,
            "profile": data.profile_id,
            "revision": data.revision,
            "job": data.job_id,
            "name": name,
            "baseline": result.baseline.model_dump_json(),
            "proposal": result.proposed.model_dump_json(),
        },
    )
    if inserted:
        append(
            db,
            inserted,
            1,
            data.request_id,
            Body(
                content=result.proposed if tailored else result.baseline,
                template="classic",
                rejected=[],
            ),
        )
    current = get(db, owner, data.request_id)
    if (current.job_id, current.profile_id, current.revision) != (
        data.job_id,
        data.profile_id,
        data.revision,
    ):
        raise HTTPException(409, "Request already used")
    return current


def save(
    db: Session,
    owner: UUID,
    doc: UUID,
    mutation: Mutation,
    body: Body,
    *,
    trusted_skills: bool = False,
) -> Document:
    current = get(db, owner, doc, True)
    prior = db.execute(
        text(
            "SELECT version,payload FROM document_versions WHERE document_id=:doc AND request_id=:key"
        ),
        {"doc": doc, "key": mutation.request_id},
    ).first()
    if prior:
        if (
            prior.version != mutation.version + 1
            or prior.payload != body.model_dump(mode="json")
            or prior.version != current.version
        ):
            raise HTTPException(409, "Version changed. Reload before saving.")
        return current
    if mutation.version != current.version:
        raise HTTPException(409, "Version changed. Reload before saving.")
    # Only the server-generated proposal may introduce a derived summary.
    source = {f.id: f for f in current.proposal.facts}
    # Only a confirmation or a stored version can introduce a new skill row.
    extra = body if trusted_skills else current.body
    for fact in extra.content.facts:
        if fact.section == "skill" and fact.source == "manual":
            source.setdefault(fact.id, fact)
    if not set(body.rejected) <= source.keys() or len(body.content.facts) != len(
        source
    ):
        raise HTTPException(422, "Invalid evidence")
    for fact in body.content.facts:
        original = source.get(fact.id)
        if not original or fact.model_dump(
            exclude={"title", "details", "url"}
        ) != original.model_dump(exclude={"title", "details", "url"}):
            raise HTTPException(422, "Update protected facts in your profile.")
    append(db, doc, current.version + 1, mutation.request_id, body)
    db.execute(
        text(
            "UPDATE documents SET version=version+1, updated_at=clock_timestamp() WHERE id=:id AND user_id=:owner"
        ),
        {"id": doc, "owner": owner},
    )
    return get(db, owner, doc)


def restore(
    db: Session, owner: UUID, doc: UUID, target: int, mutation: Mutation
) -> Document:
    return save(
        db,
        owner,
        doc,
        mutation,
        version_body(db, owner, doc, target),
        trusted_skills=True,
    )


def version_body(db: Session, owner: UUID, doc: UUID, target: int) -> Body:
    payload = db.scalar(
        text("""SELECT v.payload FROM document_versions v JOIN documents d ON d.id=v.document_id
    WHERE d.user_id=:owner AND d.id=:id AND v.version=:v"""),
        {"owner": owner, "id": doc, "v": target},
    )
    if payload is None:
        raise HTTPException(404, "Version not found")
    return normalize_skills(Body.model_validate(payload), doc)


def remove(db: Session, owner: UUID, doc: UUID, version: int):
    if get(db, owner, doc, True).version != version:
        raise HTTPException(409, "Refresh before deleting")
    db.execute(
        text("DELETE FROM documents WHERE id=:id AND user_id=:owner"),
        {"id": doc, "owner": owner},
    )
