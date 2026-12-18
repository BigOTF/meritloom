from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.config.settings import Settings
from app.db.session import build_engine, session_scope


class Health(BaseModel):
    status: Literal["ok"] = "ok"


def mount_web(app: FastAPI, directory: Path) -> None:
    if directory.is_dir():
        app.mount("/", StaticFiles(directory=directory, html=True), name="web")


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

    @app.get("/api/ready")
    def ready() -> Health:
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
