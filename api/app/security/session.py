from hashlib import sha256
from secrets import token_urlsafe
from typing import Annotated
from uuid import UUID

from fastapi import Depends, HTTPException, Request, Response
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db.session import session_scope

COOKIE = "meritloom_session"
TTL = 604800


def digest(value: str) -> str:
    return sha256(value.encode()).hexdigest()


def database(request: Request):
    if request.app.state.engine is None:
        raise HTTPException(503, "Database unavailable")
    with session_scope(request.app.state.engine) as db:
        yield db


DB = Annotated[Session, Depends(database, scope="function")]


class Account(BaseModel):
    id: UUID
    email: str
    verified: bool
    guest: bool = False


def current_user(request: Request, db: DB) -> Account:
    result = (
        db.execute(
            text("""SELECT u.id,CASE WHEN u.guest THEN '' ELSE u.email END email,u.verified,u.guest FROM users u JOIN sessions s ON u.id=s.user_id
    WHERE s.digest=:digest AND s.expires_at>now()"""),
            {"digest": digest(request.cookies.get(COOKIE, ""))},
        )
        .mappings()
        .first()
    )
    if not result:
        raise HTTPException(401, "Sign in to continue")
    return Account(**result)


User = Annotated[Account, Depends(current_user, scope="function")]


def revoke(request: Request, db: Session):
    db.execute(
        text("DELETE FROM sessions WHERE digest=:digest"),
        {"digest": digest(request.cookies.get(COOKIE, ""))},
    )


def issue_session(
    response: Response, db: Session, user_id: UUID, guest_id: UUID | None = None
) -> None:
    token = token_urlsafe(32)
    db.execute(
        text(
            "INSERT INTO sessions VALUES (:digest,:id,now()+interval '7 days',:guest)"
        ),
        {"digest": digest(token), "id": user_id, "guest": guest_id},
    )
    response.set_cookie(
        COOKIE, token, max_age=TTL, httponly=True, secure=True, samesite="lax"
    )


def throttle(request: Request, key: str, limit: int = 10):
    # Commit attempts independently so failed authentication cannot roll them back.
    if request.app.state.engine is None:
        raise HTTPException(503, "Database unavailable")
    with session_scope(request.app.state.engine) as db:
        count = db.scalar(
            text("""INSERT INTO attempts VALUES (:key,1,now()+interval '15 minutes')
        ON CONFLICT (key) DO UPDATE SET attempts=CASE WHEN attempts.until_at<=now() THEN 1 ELSE attempts.attempts+1 END,
        until_at=CASE WHEN attempts.until_at<=now() THEN excluded.until_at ELSE attempts.until_at END RETURNING attempts"""),
            {"key": digest(key)},
        )
    if count > limit:
        raise HTTPException(429, "Please try again later")
