from alembic import op

revision = "0007"
down_revision = "0006"


def upgrade():
    op.execute("""CREATE TABLE jobs(id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
    snapshot jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now())""")
    op.execute("CREATE INDEX jobs_by_owner ON jobs(user_id)")


def downgrade():
    op.drop_table("jobs")
