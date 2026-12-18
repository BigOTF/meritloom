from collections import deque
from pathlib import Path
from time import monotonic
from typing import Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.config.settings import Settings
from app.db.session import build_engine, session_scope
from app.routes.account import router as account_router
from app.routes.admin import router as admin_router
from app.routes.auth import router
from app.routes.documents import router as documents_router
from app.routes.exports import router as exports_router
from app.routes.extraction import router as extraction_router
from app.routes.ingest import router as ingest_router
from app.routes.interview import router as interview_router
from app.routes.jobs import router as jobs_router
from app.routes.matching import router as matching_router
from app.routes.profile import router as profile_router
from app.routes.quality import router as quality_router
from app.routes.tailoring import router as tailoring_router


class Health(BaseModel):
    status: Literal["ok"] = "ok"


class PublicFiles(StaticFiles):
    def lookup_path(self, path):
        full, info = super().lookup_path(path)
        if full and Path(full).is_relative_to(
            (Path(self.directory) / "admin").resolve()
        ):
            return "", None
        return full, info


def mount_web(app: FastAPI, directory: Path) -> None:
    if directory.is_dir():
        app.mount("/", PublicFiles(directory=directory, html=True), name="web")


def create_app(settings: Settings | None = None) -> FastAPI:
    config = settings or Settings()
    public = config.environment == "production"
    app = FastAPI(
        title="Meritloom API",
        openapi_url=None if public else "/api/openapi.json",
        docs_url=None if public else "/api/docs",
        redoc_url=None,
    )

    @app.get("/api/health")
    def health() -> Health:
        return Health()

    engine = build_engine(config.database_url) if config.database_url else None

    app.state.engine = engine
    app.state.settings = config
    app.state.requests = deque(maxlen=1000)
    app.include_router(router)
    app.include_router(admin_router)
    app.include_router(exports_router)
    app.include_router(documents_router)
    app.include_router(tailoring_router)
    app.include_router(quality_router)
    app.include_router(matching_router)
    app.include_router(jobs_router)
    app.include_router(interview_router)
    app.include_router(extraction_router)
    app.include_router(ingest_router)
    app.include_router(profile_router)
    app.include_router(account_router)

    origins = {config.origin}
    if config.environment == "development" and config.origin == "http://localhost:8000":
        origins.add("http://localhost:3000")

    @app.middleware("http")
    async def protect(request: Request, call_next):
        if request.method not in {"GET", "HEAD", "OPTIONS"} and (
            request.headers.get("origin") not in origins
            or request.headers.get("x-meritloom") != "1"
        ):
            return JSONResponse({"detail": "Request origin rejected"}, status_code=403)
        start = monotonic()
        response = await call_next(request)
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Content-Security-Policy"] = (
            "frame-ancestors 'none'; object-src 'none'; base-uri 'self'"
        )
        response.headers["Permissions-Policy"] = (
            "camera=(), microphone=(), geolocation=()"
        )
        if request.url.path.startswith("/api/"):
            app.state.requests.append((monotonic() - start, response.status_code))
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.exception_handler(RequestValidationError)
    async def invalid(request, exc):
        return JSONResponse({"detail": "Check the submitted fields."}, status_code=422)

    @app.exception_handler(SQLAlchemyError)
    async def db_failure(request, exc):
        return JSONResponse({"detail": "Database unavailable"}, status_code=503)

    @app.get("/api/ready")
    def ready() -> Health:
        engine = app.state.engine
        if engine is not None:
            try:
                with session_scope(engine) as session:
                    session.execute(text("SELECT 1"))
                return Health()
            except SQLAlchemyError:
                pass
        raise HTTPException(503, "Database unavailable")

    @app.api_route(
        "/api/{missing:path}",
        methods=["GET", "POST", "PUT", "DELETE", "PATCH"],
        include_in_schema=False,
    )
    def unknown_api(missing: str):
        raise HTTPException(404, "Unknown API route")

    mount_web(app, Path(__file__).resolve().parents[2] / "web" / "out")
    return app
