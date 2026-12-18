from uuid import UUID

from fastapi import APIRouter, HTTPException, Response

from app.repositories.documents import get
from app.repositories.metrics import record
from app.security.session import DB, User
from app.services.exports import MEDIA, Kind, render

router = APIRouter(prefix="/api/documents")


@router.get("/{doc}/export/{kind}", response_class=Response)
def download(doc: UUID, kind: Kind, version: int, user: User, db: DB) -> Response:
    current = get(db, user.id, doc)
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
