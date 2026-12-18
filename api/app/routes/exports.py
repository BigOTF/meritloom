from uuid import UUID

from fastapi import APIRouter, HTTPException, Request, Response
from sqlalchemy import text

from app.repositories.documents import get
from app.repositories.metrics import record
from app.security.session import COOKIE, DB, User, digest
from app.services.exports import MEDIA, Kind, render

router = APIRouter(prefix="/api/documents")


@router.get("/{doc}/export/{kind}", response_class=Response)
def download(
    doc: UUID, kind: Kind, version: int, user: User, db: DB, request: Request
) -> Response:
    owner = user.id
    if user.guest:
        if request.headers.get("x-meritloom") != "1":
            raise HTTPException(403, "Use the editor to download.")
        if not db.scalar(
            text(
                "UPDATE users SET downloaded=true WHERE id=:uid AND guest AND NOT downloaded RETURNING id"
            ),
            {"uid": user.id},
        ):
            raise HTTPException(402, "Sign in to download again.")
    else:
        linked = db.scalar(
            text("""SELECT u.id FROM sessions s JOIN users u ON u.id=s.guest_id
        JOIN documents d ON d.user_id=u.id WHERE s.digest=:digest AND s.user_id=:uid AND u.guest
        AND d.id=:doc AND s.expires_at>now() AND u.created_at>now()-interval '7 days'"""),
            {
                "uid": user.id,
                "digest": digest(request.cookies.get(COOKIE, "")),
                "doc": doc,
            },
        )
        owner = linked or owner
    current = get(db, owner, doc)
    if version != current.version:
        raise HTTPException(409, "Refresh the document before downloading.")
    try:
        data = render(current.body, kind)
    except ValueError:
        raise HTTPException(
            422, "Check document length and characters or try the other format."
        ) from None
    record(db, user.id, "export")
    return Response(
        data,
        media_type=MEDIA[kind],
        headers={
            "Content-Disposition": f'attachment; filename="resume-v{version}.{kind}"',
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
        },
    )
