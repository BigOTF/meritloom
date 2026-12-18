from secrets import token_urlsafe
from typing import Literal

import httpx
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, BackgroundTasks, HTTPException, Request, Response
from pydantic import BaseModel, EmailStr, Field, SecretStr
from sqlalchemy import text

from app.config.settings import Settings
from app.routes.auth import hasher
from app.security.session import COOKIE, DB, User, digest, throttle

router = APIRouter(prefix="/api/account")


class Address(BaseModel):
    email: EmailStr


class Confirm(BaseModel):
    kind: Literal["reset", "verify"]
    token: SecretStr = Field(min_length=32, max_length=100)
    password: SecretStr | None = Field(default=None, min_length=12, max_length=128)


class Delete(BaseModel):
    password: SecretStr = Field(min_length=12, max_length=128)


def send_link(settings: Settings, email: str, kind: str, token: str) -> bool:
    if not settings.resend_key or not settings.sender:
        return False
    title = "Verify your email" if kind == "verify" else "Reset your password"
    url = f"{settings.origin}/account/#{kind}={token}"
    try:
        result = httpx.post(
            "https://api.resend.com/emails",
            timeout=8,
            headers={
                "Authorization": "Bearer " + settings.resend_key.get_secret_value()
            },
            json={
                "from": settings.sender,
                "to": [email],
                "subject": "Meritloom | " + title,
                "text": f"{title} within 30 minutes. If you did not request this, ignore this email.\n\n{url}",
            },
        )
        return result.is_success
    except httpx.HTTPError:
        return False


def mint(db, uid, kind):
    token = token_urlsafe(32)
    db.execute(
        text("""INSERT INTO mail_tokens VALUES (:hash,:uid,:kind,now()+interval '30 minutes')
    ON CONFLICT (user_id,kind) DO UPDATE SET digest=excluded.digest,expires_at=excluded.expires_at"""),
        {"hash": digest(token), "uid": uid, "kind": kind},
    )
    return token


@router.post("/verify", status_code=204)
def verify(user: User, request: Request, db: DB) -> None:
    if user.verified:
        return
    throttle(request, "verify:" + str(user.id), 3)
    if not send_link(
        request.app.state.settings, user.email, "verify", mint(db, user.id, "verify")
    ):
        raise HTTPException(503, "Email is unavailable. Try again later.")


@router.post("/recover", status_code=202)
def recover(
    data: Address, request: Request, db: DB, tasks: BackgroundTasks
) -> dict[str, str]:
    email = data.email.lower()
    throttle(request, "recover:" + email, 3)
    throttle(request, "recover-ip:" + request.client.host, 30)
    settings = request.app.state.settings
    if not settings.resend_key or not settings.sender:
        raise HTTPException(503, "Email is unavailable. Try again later.")
    uid = db.scalar(text("SELECT id FROM users WHERE email=:email"), {"email": email})
    if uid:
        tasks.add_task(send_link, settings, email, "reset", mint(db, uid, "reset"))
    return {"message": "If an account exists, check your email."}


@router.post("/confirm", status_code=204)
def consume(data: Confirm, db: DB) -> None:
    uid = db.scalar(
        text(
            """DELETE FROM mail_tokens WHERE kind=:kind AND digest=:digest AND expires_at>now() RETURNING user_id"""
        ),
        {"kind": data.kind, "digest": digest(data.token.get_secret_value())},
    )
    if not uid:
        raise HTTPException(400, "This link has expired or has already been used.")
    if data.kind == "verify":
        db.execute(text("UPDATE users SET verified=true WHERE id=:id"), {"id": uid})
    else:
        if not data.password:
            raise HTTPException(422, "Enter a new password.")
        db.execute(
            text("UPDATE users SET password_hash=:password,verified=true WHERE id=:id"),
            {"password": hasher.hash(data.password.get_secret_value()), "id": uid},
        )
        db.execute(text("DELETE FROM sessions WHERE user_id=:id"), {"id": uid})


@router.post("/delete", status_code=204)
def erase(
    data: Delete, user: User, request: Request, response: Response, db: DB
) -> None:
    throttle(request, "delete:" + str(user.id), 5)
    stored = db.scalar(
        text("SELECT password_hash FROM users WHERE id=:id FOR UPDATE"), {"id": user.id}
    )
    try:
        hasher.verify(stored, data.password.get_secret_value())
    except VerifyMismatchError:
        raise HTTPException(403, "Incorrect password") from None
    db.execute(
        text("DELETE FROM attempts WHERE key=:key"),
        [
            {"key": digest(value)}
            for value in (
                "verify:" + str(user.id),
                "delete:" + str(user.id),
                "email:" + user.email,
                "recover:" + user.email,
            )
        ],
    )
    db.execute(text("DELETE FROM users WHERE id=:id"), {"id": user.id})
    response.delete_cookie(COOKIE, secure=True, httponly=True)
