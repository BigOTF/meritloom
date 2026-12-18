from typing import Literal

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.config.settings import Settings
from app.db.session import build_engine, session_scope


class Health(BaseModel):
    status: Literal["ok"] = "ok"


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

    return app
