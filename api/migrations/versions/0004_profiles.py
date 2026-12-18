from alembic import op

revision = "0004"
down_revision = "0003"


def upgrade():
    op.execute("""CREATE TABLE profiles (
        id uuid PRIMARY KEY, user_id uuid NOT NULL UNIQUE REFERENCES users ON DELETE CASCADE,
        version bigint NOT NULL CHECK(version>0), content jsonb NOT NULL)""")
    op.execute("""CREATE TABLE profile_revisions(
        profile_id uuid REFERENCES profiles ON DELETE CASCADE,
        version bigint, content jsonb NOT NULL, approved_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY(profile_id,version))""")
    op.execute("""CREATE FUNCTION immutable_revision() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'Approved revision is immutable'; END; $$""")
    op.execute("""CREATE TRIGGER no_edits BEFORE UPDATE ON profile_revisions
    FOR EACH ROW EXECUTE FUNCTION immutable_revision()""")


def downgrade():
    op.drop_table("profile_revisions")
    op.execute("DROP FUNCTION immutable_revision()")
    op.drop_table("profiles")
