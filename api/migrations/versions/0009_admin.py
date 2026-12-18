from alembic import op

revision = "0009"
down_revision = "0008"


def upgrade():
    op.execute("ALTER TABLE users ADD COLUMN is_admin boolean NOT NULL DEFAULT false")
    op.execute("""CREATE TABLE app_events (
        user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
        kind text NOT NULL CHECK(kind IN ('upload','generation','export','admin_view')),
        created_at timestamptz NOT NULL DEFAULT now())""")
    op.create_index("events_owner", "app_events", ["user_id"])


def downgrade():
    op.drop_table("app_events")
    op.drop_column("users", "is_admin")
