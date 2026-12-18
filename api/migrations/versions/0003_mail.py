from alembic import op

revision = "0003"
down_revision = "0002"


def upgrade():
    op.execute("""CREATE TABLE mail_tokens(
      digest text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
      kind text NOT NULL, expires_at timestamptz NOT NULL, UNIQUE(user_id,kind))""")


def downgrade():
    op.drop_table("mail_tokens")
