from alembic import op

revision = "0006"
down_revision = "0005"


def upgrade():
    op.execute(
        "CREATE TABLE interviews(user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE, history jsonb NOT NULL)"
    )


def downgrade():
    op.drop_table("interviews")
