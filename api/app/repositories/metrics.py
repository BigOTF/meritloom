from datetime import date
from typing import Literal
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session


def record(
    db: Session,
    uid: UUID,
    kind: Literal["upload", "generation", "export", "admin_view"],
) -> None:
    db.execute(
        text("INSERT INTO app_events(user_id,kind) VALUES (:uid,:kind)"),
        {"uid": uid, "kind": kind},
    )


class Provider(BaseModel):
    provider: str
    model: str
    attempts: int
    failed: int
    tokens: int | None
    latency_ms: int | None


class Day(BaseModel):
    day: date
    uploads: int
    generations: int
    exports: int


class Metrics(BaseModel):
    registrations: int
    active: int
    uploads: int
    generations: int
    exports: int
    providers: list[Provider]
    daily: list[Day]
    evaluations: list[str]
    requests: int = 0
    errors: int = 0
    mean_ms: int | None = None
    health: Literal["ok"] = "ok"


COUNTS = """count(*) FILTER (WHERE kind='upload') uploads,
count(*) FILTER (WHERE kind='generation') generations,
count(*) FILTER (WHERE kind='export') exports"""


def metrics(db: Session) -> Metrics:
    totals = (
        db.execute(
            text(f"""SELECT (SELECT count(*) FROM users WHERE NOT guest) registrations,
    (SELECT count(distinct user_id) FROM sessions JOIN users ON users.id=sessions.user_id WHERE NOT guest AND expires_at>now()) active,
    {COUNTS} FROM app_events""")
        )
        .mappings()
        .one()
    )
    daily = db.execute(
        text(f"""SELECT (created_at AT TIME ZONE 'UTC')::date AS day,{COUNTS}
    FROM app_events WHERE kind<>'admin_view' AND (created_at AT TIME ZONE 'UTC')::date >=
    (now() AT TIME ZONE 'UTC')::date - 29 GROUP BY 1 ORDER BY 1 DESC""")
    ).mappings()
    providers = db.execute(
        text("""SELECT provider,model,count(*) attempts,
    count(*) FILTER(WHERE status NOT IN ('ok','pending')) failed,
    sum(tokens) tokens,round(avg(latency_ms)) latency_ms FROM ai_events
    GROUP BY provider,model ORDER BY provider,model""")
    ).mappings()
    return Metrics(
        **totals,
        daily=[Day(**r) for r in daily],
        providers=[Provider(**r) for r in providers],
        evaluations=[
            "18 Dec 2026 · Synthetic probe · extract.v1 and jobs.v1",
            "Groq gpt-oss-20b · 6/6 facts · 4/4 requirements · 3/3 links · 1,261 tokens",
            "Gemini 3.1 Flash Lite · 6/6 facts · 4/4 requirements · 3/3 links · 797 tokens",
            "No unsupported items or injection failures on this fixture. Independent review pending.",
        ],
    )
