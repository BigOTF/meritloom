from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from app.agents.extraction import Labels, extract
from app.repositories.usage import QuotaExceeded, Usage
from app.schemas.profile import Content
from app.security.session import User
from app.services.gateway import Gateway, Unavailable

router = APIRouter()


class Input(BaseModel):
    text: str = Field(min_length=1, max_length=32000)
    provider: Literal["groq", "gemini"]


@router.post("/api/extract")
def propose(data: Input, user: User, request: Request) -> Content:
    gateway = Gateway(request.app.state.settings, Usage(request.app.state.engine))
    try:
        return extract(
            data.text,
            lambda text: gateway.generate(
                user.id, "extract", text, (data.provider,), Labels
            ),
        )
    except QuotaExceeded:
        raise HTTPException(429, "Daily AI quota reached") from None
    except Unavailable:
        raise HTTPException(503, "Try again or enter information manually") from None
    except ValueError:
        raise HTTPException(422, "Use a shorter excerpt") from None
