from alembic import op

revision = "0010"
down_revision = "0009"


def upgrade():
    op.execute(
        "ALTER TABLE users ADD COLUMN guest boolean NOT NULL DEFAULT false, ADD COLUMN downloaded boolean NOT NULL DEFAULT false"
    )
    op.execute(
        "ALTER TABLE sessions ADD COLUMN guest_id uuid REFERENCES users ON DELETE SET NULL"
    )
    op.execute("DELETE FROM mail_tokens")


def downgrade():
    op.execute("DELETE FROM users WHERE guest")
    op.drop_column("sessions", "guest_id")
    op.drop_column("users", "downloaded")
    op.drop_column("users", "guest")
