from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field, SecretStr
from sqlalchemy import text

from app.routes.auth import hasher
from app.security.session import COOKIE, DB, User, digest, throttle

router = APIRouter(prefix="/api/account")


class Delete(BaseModel):
    password: SecretStr = Field(min_length=8, max_length=128)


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
    db.execute(
        text(
            "DELETE FROM users WHERE guest AND id IN (SELECT guest_id FROM sessions WHERE user_id=:id)"
        ),
        {"id": user.id},
    )
    db.execute(text("DELETE FROM users WHERE id=:id"), {"id": user.id})
    response.delete_cookie(COOKIE, secure=True, httponly=True)
