from uuid import UUID, uuid4

from sqlalchemy import Engine, text

from app.db.session import session_scope


class QuotaExceeded(Exception):
    pass


class Usage:
    def __init__(self, engine: Engine, limit: int = 20):
        self.engine = engine
        self.limit = limit

    def reserve(self, user_id: UUID, provider: str, model: str, prompt: str) -> UUID:
        event = uuid4()
        with session_scope(self.engine) as db:
            count = db.scalar(
                text("""INSERT INTO ai_quota VALUES (:uid,(now() AT TIME ZONE 'UTC')::date,1)
                ON CONFLICT(user_id,day) DO UPDATE SET attempts=ai_quota.attempts+1
                WHERE ai_quota.attempts<:limit RETURNING attempts"""),
                {"uid": user_id, "limit": self.limit},
            )
            if count is None or count > self.limit:
                raise QuotaExceeded
            db.execute(
                text("""INSERT INTO ai_events (id,user_id,provider,model,prompt)
            VALUES (:id,:uid,:provider,:model,:prompt)"""),
                {
                    "id": event,
                    "uid": user_id,
                    "provider": provider,
                    "model": model,
                    "prompt": prompt,
                },
            )
        return event

    def finish(
        self, event: UUID, status: str, elapsed: int, tokens: int | None
    ) -> None:
        with session_scope(self.engine) as db:
            db.execute(
                text(
                    "UPDATE ai_events SET status=:status,latency_ms=:ms,tokens=:tokens WHERE id=:id"
                ),
                {"id": event, "status": status, "ms": elapsed, "tokens": tokens},
            )
