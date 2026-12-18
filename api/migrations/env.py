from alembic import context

from app.config.settings import Settings
from app.db.session import Base, build_engine


def migrate(connection):
    context.configure(connection=connection, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()


external = context.config.attributes.get("connection")
if context.is_offline_mode():
    context.configure(url="postgresql://", target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()
elif external is not None:
    migrate(external)
else:
    url = Settings().migration_url
    if not url:
        raise RuntimeError("Set MERITLOOM_MIGRATION_URL to a direct Neon URL")
    with build_engine(url).connect() as connection:
        migrate(connection)
