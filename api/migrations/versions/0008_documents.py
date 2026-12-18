from alembic import op

revision = "0008"
down_revision = "0007"


def upgrade():
    op.execute("""CREATE TABLE documents(
        id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
        profile_id uuid NOT NULL, revision bigint NOT NULL,
        job_id uuid NOT NULL REFERENCES jobs ON DELETE CASCADE,
        baseline jsonb NOT NULL, proposal jsonb NOT NULL, name text NOT NULL,
        version integer NOT NULL DEFAULT 1, updated_at timestamptz NOT NULL DEFAULT now(),
        FOREIGN KEY(profile_id,revision) REFERENCES profile_revisions ON DELETE CASCADE)""")
    op.execute("CREATE INDEX documents_owner ON documents(user_id,updated_at)")
    op.execute("""CREATE TABLE document_versions(
        document_id uuid REFERENCES documents ON DELETE CASCADE,
        version integer NOT NULL, request_id uuid NOT NULL, payload jsonb NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(document_id,version),
        UNIQUE(document_id,request_id))""")
    op.execute(
        "CREATE TRIGGER no_edits BEFORE UPDATE ON document_versions FOR EACH ROW EXECUTE FUNCTION immutable_revision()"
    )


def downgrade():
    op.drop_table("document_versions")
    op.drop_table("documents")
