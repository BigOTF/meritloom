"""Account credentials, revocable cookies and shared rate limits."""

from alembic import op

revision = "0002"
down_revision = "0001"


def upgrade():
    op.execute("""CREATE TABLE users (
        id uuid PRIMARY KEY, email text UNIQUE NOT NULL,
        password_hash text NOT NULL, verified boolean NOT NULL DEFAULT false,
        created_at timestamptz NOT NULL DEFAULT now())""")
    op.execute("""CREATE TABLE sessions (
        digest text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
        expires_at timestamptz NOT NULL)""")
    op.execute("CREATE INDEX sessions_owner ON sessions(user_id)")
    op.execute(
        "CREATE TABLE attempts (key text PRIMARY KEY, attempts integer NOT NULL, until_at timestamptz NOT NULL)"
    )


def downgrade():
    for table in ("attempts", "sessions", "users"):
        op.drop_table(table)
