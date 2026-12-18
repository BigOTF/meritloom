from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Request

from app.agents.quality import Flags, Report, checked_notes, evaluate, writing
from app.repositories.usage import QuotaExceeded, Usage
from app.routes.matching import retrieve
from app.security.session import DB, User
from app.services.gateway import Gateway, Unavailable

router = APIRouter(prefix="/api/jobs")


@router.post("/{job_id}/quality")
def quality(
    job_id: UUID,
    user: User,
    db: DB,
    request: Request,
    provider: Literal["groq", "gemini"] | None = None,
) -> Report:
    ctx = retrieve(job_id, user, db)
    report = evaluate(ctx.job, ctx.content)
    if provider:
        facts = [
            f
            for f in ctx.content.facts
            if f.section in ("employment", "project", "achievement")
        ][:10]
        if facts:
            excerpts = "\n".join(
                f"{i}: {writing(f)[:240]}" for i, f in enumerate(facts)
            )
            gateway = Gateway(
                request.app.state.settings, Usage(request.app.state.engine)
            )
            try:
                flags = gateway.generate(
                    user.id, "quality", excerpts, (provider,), Flags
                )
            except (Unavailable, QuotaExceeded, ValueError):
                raise HTTPException(
                    503, "Writing review unavailable. Use local analysis."
                ) from None
            report.notes.extend(checked_notes(flags, facts))
    return report
