from fastapi import APIRouter, HTTPException, Request
from starlette.concurrency import run_in_threadpool

from app.repositories.metrics import record
from app.security.session import DB, User
from app.services.ingest import LIMIT, clean, extract

router = APIRouter()


@router.post("/api/ingest/{kind}")
async def ingest(kind: str, request: Request, user: User, db: DB) -> dict[str, str]:
    mime = {
        "pdf": "application/pdf",
        "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "text": "text/plain",
    }
    if request.headers.get("content-type", "").split(";")[0] != mime.get(kind):
        raise HTTPException(415, "Use PDF, DOCX or plain text")
    data = bytearray()
    async for part in request.stream():
        if len(data) + len(part) > LIMIT:
            raise HTTPException(413, "Maximum file size is 5 MiB")
        data.extend(part)
    try:
        text = (
            clean(data.decode("utf-8"))
            if kind == "text"
            else await run_in_threadpool(extract, "resume." + kind, bytes(data))
        )
    except ValueError:
        raise HTTPException(
            422, "Could not read this file. Try pasting the text instead."
        ) from None
    if kind != "text":
        await run_in_threadpool(record, db, user.id, "upload")
    return {"text": text}
