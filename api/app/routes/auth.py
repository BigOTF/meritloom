from secrets import compare_digest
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
    issue_session,
    revoke,
    throttle,
)

router = APIRouter(prefix="/api/auth")
hasher = PasswordHasher()
dummy = hasher.hash(str(uuid4()))


class Credentials(BaseModel):
    email: EmailStr
    password: SecretStr = Field(min_length=12, max_length=128)


def check_attempt(request: Request, email: str):
    throttle(request, "address:" + request.client.host, 60)
    throttle(request, "email:" + email)


@router.post("/register", status_code=201)
def register(
    data: Credentials, request: Request, response: Response, db: DB
) -> Account:
    email = data.email.lower()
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
        raise HTTPException(
            409, "Unable to register. Try signing in or recovering your account."
        )
    revoke(request, db)
    issue_session(response, db, uid)
    return Account(id=uid, email=email, verified=False)


@router.post("/login")
def login(data: Credentials, request: Request, response: Response, db: DB) -> Account:
    email = data.email.lower()
    check_attempt(request, email)
    row = (
        db.execute(
            text("SELECT * FROM users WHERE email=:email FOR UPDATE"), {"email": email}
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
    revoke(request, db)
    issue_session(response, db, row["id"])
    return Account(**row)


@router.get("/me")
def me(user: User) -> Account:
    return user


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, db: DB) -> None:
    revoke(request, db)
    response.delete_cookie(COOKIE, secure=True, httponly=True)
