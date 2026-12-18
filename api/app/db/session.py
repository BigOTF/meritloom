from collections.abc import Iterator
from contextlib import contextmanager

from pydantic import SecretStr
from sqlalchemy import Engine, create_engine, make_url
from sqlalchemy.orm import DeclarativeBase, Session
from sqlalchemy.pool import NullPool


class Base(DeclarativeBase):
    pass


def build_engine(url: SecretStr) -> Engine:
    parsed = make_url(url.get_secret_value())
    if (
        parsed.drivername != "postgresql"
        or not parsed.host
        or not parsed.host.endswith(".neon.tech")
        or parsed.query.get("sslmode") not in {"require", "verify-full"}
        or set(parsed.query) - {"sslmode", "channel_binding"}
    ):
        raise ValueError("Expected a Neon PostgreSQL connection with TLS")
    return create_engine(
        parsed.set(drivername="postgresql+psycopg"),
        poolclass=NullPool,
        hide_parameters=True,
        connect_args={"connect_timeout": 8},
    )


@contextmanager
def session_scope(engine: Engine) -> Iterator[Session]:
    with (
        Session(engine, join_transaction_mode="create_savepoint") as session,
        session.begin(),
    ):
        yield session
