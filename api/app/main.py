from typing import Literal

from fastapi import FastAPI
from pydantic import BaseModel

from app.config.settings import Settings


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

    return app
