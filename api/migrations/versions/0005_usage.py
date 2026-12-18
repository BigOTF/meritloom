from alembic import op

revision = "0005"
down_revision = "0004"


def upgrade():
    op.execute("""CREATE TABLE ai_quota (
        user_id uuid REFERENCES users ON DELETE CASCADE,
        day date, attempts integer NOT NULL CHECK(attempts>0),
        PRIMARY KEY (user_id,day))""")
    op.execute("""CREATE TABLE ai_events (
        id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now(),
        provider text NOT NULL, model text NOT NULL, prompt text NOT NULL,
        status text NOT NULL DEFAULT 'pending', latency_ms integer, tokens integer)""")


def downgrade():
    op.drop_table("ai_events")
    op.drop_table("ai_quota")
