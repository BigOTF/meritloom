from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import FileResponse
from sqlalchemy import text

from app.repositories.metrics import Metrics, metrics, record
from app.security.session import DB, User


def authorize(user: User, db: DB) -> None:
    if not user.verified or not db.scalar(
        text("SELECT is_admin FROM users WHERE id=:id"), {"id": user.id}
    ):
        raise HTTPException(403, "Administrator access required")
    record(db, user.id, "admin_view")


router = APIRouter(dependencies=[Depends(authorize, scope="function")])


@router.get("/api/admin/metrics")
def report(db: DB, request: Request) -> Metrics:
    result = metrics(db)
    samples = list(request.app.state.requests)
    result.requests = len(samples)
    result.errors = sum(code >= 400 for _, code in samples)
    if samples:
        result.mean_ms = round(
            1000 * sum(duration for duration, _ in samples) / len(samples)
        )
    return result


@router.get("/admin", include_in_schema=False)
@router.get("/admin/", include_in_schema=False)
@router.get("/admin/index.html", include_in_schema=False)
def page() -> FileResponse:
    path = Path(__file__).resolve().parents[3] / "web" / "out" / "admin" / "index.html"
    if not path.is_file():
        raise HTTPException(404)
    return FileResponse(path, headers={"Cache-Control": "private, no-store"})
