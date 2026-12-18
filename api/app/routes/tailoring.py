from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Request

from app.agents.tailoring import Comparison, Plan, tailor
from app.repositories.metrics import record
from app.repositories.usage import Usage
from app.routes.matching import retrieve
from app.security.session import DB, User
from app.services.gateway import Gateway, permitted

router = APIRouter(prefix="/api/jobs")


@router.post("/{job_id}/tailor")
def compare(
    job_id: UUID,
    revision: int,
    profile_id: UUID,
    user: User,
    db: DB,
    request: Request,
    provider: Literal["groq", "gemini", "auto"] | None = None,
) -> Comparison:
    context = retrieve(job_id, user, db)
    if revision != context.revision or context.profile_id != profile_id:
        raise HTTPException(409, "Approved profile changed. Refresh the match.")

    def select(payload: str) -> Plan:
        gateway = Gateway(request.app.state.settings, Usage(request.app.state.engine))
        return gateway.generate(
            user.id, "tailoring", payload, permitted(provider), Plan
        )

    result = tailor(context, select if provider else None)
    record(db, user.id, "generation")
    return result
