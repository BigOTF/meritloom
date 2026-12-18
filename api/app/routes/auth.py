import re
from secrets import compare_digest, token_urlsafe
from uuid import uuid4

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, EmailStr, Field, SecretStr
from sqlalchemy import text

from app.security.session import (
    COOKIE,
    DB,
    Account,
    User,
    current_user,
    issue_session,
    revoke,
    throttle,
)

router = APIRouter(prefix="/api/auth")
hasher = PasswordHasher()
dummy = hasher.hash(str(uuid4()))


class Credentials(BaseModel):
    email: EmailStr
    password: SecretStr = Field(min_length=8, max_length=128)


def check_attempt(request: Request, email: str):
    throttle(request, "address:" + request.client.host, 60)
    throttle(request, "email:" + email)


def previous(request: Request, db: DB) -> Account | None:
    try:
        return current_user(request, db)
    except HTTPException as exc:
        if exc.status_code != 401:
            raise
        return None


@router.post("/guest")
def guest(request: Request, response: Response, db: DB) -> Account:
    existing = previous(request, db)
    if existing:
        return existing
    throttle(request, "guest:" + request.client.host, 10)
    db.execute(
        text(
            """DELETE FROM users WHERE id IN (SELECT id FROM users WHERE guest AND created_at<now()-interval '7 days' LIMIT 50)"""
        )
    )
    uid = uuid4()
    db.execute(
        text(
            "INSERT INTO users(id,email,password_hash,guest) VALUES (:id,:email,:hash,true)"
        ),
        {
            "id": uid,
            "email": f"{uid}@guest.invalid",
            "hash": hasher.hash(token_urlsafe(32)),
        },
    )
    issue_session(response, db, uid)
    return Account(id=uid, email="", verified=False, guest=True)


def check_password(value: str) -> None:
    if len(value) < 8 or not all(
        re.search(rule, value)
        for rule in (r"[A-Z]", r"[a-z]", r"[0-9]", r"[^A-Za-z0-9\s]")
    ):
        raise HTTPException(
            422,
            "Use at least 8 characters with uppercase, lowercase, a number and a symbol.",
        )


@router.post("/register", status_code=201)
def register(
    data: Credentials, request: Request, response: Response, db: DB
) -> Account:
    email = data.email.lower()
    check_password(data.password.get_secret_value())
    settings = request.app.state.settings
    if settings.staging:
        invite = settings.staging_invite
        if (
            not settings.staging_email
            or email != settings.staging_email.lower()
            or not invite
            or len(invite.get_secret_value().strip()) < 32
            or not compare_digest(
                invite.get_secret_value().encode(),
                request.headers.get("x-staging-invite", "").encode(),
            )
        ):
            raise HTTPException(403, "Registration is restricted on staging")
    check_attempt(request, email)
    prior = previous(request, db)
    if prior and prior.guest:
        from sqlalchemy.exc import IntegrityError

        try:
            changed = db.scalar(
                text("""UPDATE users SET email=:email,password_hash=:hash,guest=false,created_at=now()
              WHERE id=:id AND guest RETURNING id"""),
                {
                    "email": email,
                    "hash": hasher.hash(data.password.get_secret_value()),
                    "id": prior.id,
                },
            )
        except IntegrityError:
            raise HTTPException(409, "Try signing in instead.") from None
        if not changed:
            raise HTTPException(409, "Refresh your session.")
        revoke(request, db)
        issue_session(response, db, prior.id)
        return Account(id=prior.id, email=email, verified=False)
    uid = uuid4()
    row = db.scalar(
        text("""INSERT INTO users(id,email,password_hash) VALUES (:id,:email,:hash)
    ON CONFLICT DO NOTHING RETURNING id"""),
        {
            "id": uid,
            "email": email,
            "hash": hasher.hash(data.password.get_secret_value()),
        },
    )
    if not row:
        raise HTTPException(409, "Unable to register. Try signing in.")
    revoke(request, db)
    issue_session(response, db, uid)
    return Account(id=uid, email=email, verified=False)


@router.post("/login")
def login(data: Credentials, request: Request, response: Response, db: DB) -> Account:
    email = data.email.lower()
    check_attempt(request, email)
    row = (
        db.execute(
            text("SELECT * FROM users WHERE email=:email AND NOT guest FOR UPDATE"),
            {"email": email},
        )
        .mappings()
        .first()
    )
    try:
        hasher.verify(
            row["password_hash"] if row else dummy, data.password.get_secret_value()
        )
    except VerifyMismatchError:
        row = None
    if not row:
        raise HTTPException(401, "Invalid email or password")
    prior = previous(request, db)
    revoke(request, db)
    issue_session(response, db, row["id"], prior.id if prior and prior.guest else None)
    return Account(**row)


@router.get("/me")
def me(user: User) -> Account:
    return user


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, db: DB) -> None:
    revoke(request, db)
    response.delete_cookie(COOKIE, secure=True, httponly=True)
