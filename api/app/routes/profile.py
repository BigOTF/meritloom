from uuid import uuid4

from fastapi import APIRouter, HTTPException
from sqlalchemy import text

from app.agents.extraction import repair_imports
from app.schemas.profile import Content, Draft, Profile, Version
from app.security.session import DB, User

router = APIRouter(prefix="/api/profile")


@router.get("")
def read_profile(user: User, db: DB) -> Profile | None:
    row = (
        db.execute(
            text("""SELECT id,version,content,
        (SELECT max(version) FROM profile_revisions r WHERE r.profile_id=p.id) AS approved_version
        FROM profiles p WHERE user_id=:uid"""),
            {"uid": user.id},
        )
        .mappings()
        .first()
    )
    if not row:
        return None
    profile = Profile(**row)
    profile.content = repair_imports(profile.content)
    return profile


def require_profile(user, db) -> Profile:
    profile = read_profile(user, db)
    if profile is None:
        raise HTTPException(404, "Profile not found")
    return profile


def guard(db, user, version):
    actual = db.scalar(
        text("SELECT version FROM profiles WHERE user_id=:uid AND id=:id FOR UPDATE"),
        {"uid": user.id, "id": version.id},
    )
    if actual is None:
        raise HTTPException(404, "Profile not found")
    if actual != version.version:
        raise HTTPException(409, "The profile has changed. Reload before editing.")


@router.post("", status_code=201)
def create(content: Content, user: User, db: DB) -> Profile:
    created = db.scalar(
        text("""INSERT INTO profiles VALUES (:id,:uid,1,CAST(:content AS jsonb))
    ON CONFLICT (user_id) DO NOTHING RETURNING id"""),
        {"id": uuid4(), "uid": user.id, "content": content.model_dump_json()},
    )
    if not created:
        raise HTTPException(409, "Profile already exists")
    return require_profile(user, db)


@router.put("")
def save(draft: Draft, user: User, db: DB) -> Profile:
    guard(db, user, draft)
    db.execute(
        text(
            "UPDATE profiles SET content=CAST(:content AS jsonb),version=version+1 WHERE user_id=:uid"
        ),
        {"content": draft.content.model_dump_json(), "uid": user.id},
    )
    return require_profile(user, db)


@router.post("/approve")
def approve(version: Version, user: User, db: DB) -> Profile:
    guard(db, user, version)
    profile = require_profile(user, db)
    if not profile.content.facts:
        raise HTTPException(422, "Add a career fact first")
    db.execute(
        text("""INSERT INTO profile_revisions(profile_id,version,content)
    SELECT id,version,content FROM profiles WHERE user_id=:uid ON CONFLICT DO NOTHING"""),
        {"uid": user.id},
    )
    return require_profile(user, db)


@router.get("/approved/{version}")
def approved(version: int, user: User, db: DB) -> Content:
    value = db.scalar(
        text(
            """SELECT r.content FROM profile_revisions r JOIN profiles p ON p.id=r.profile_id WHERE p.user_id=:uid AND r.version=:v"""
        ),
        {"uid": user.id, "v": version},
    )
    if not value:
        raise HTTPException(404, "Revision not found")
    return repair_imports(Content.model_validate(value))


@router.delete("", status_code=204)
def delete_profile(version: Version, user: User, db: DB) -> None:
    guard(db, user, version)
    db.execute(text("DELETE FROM profiles WHERE user_id=:uid"), {"uid": user.id})
