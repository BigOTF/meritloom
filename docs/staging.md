# Meritloom staging

Use synthetic career data only. The site shell is public. Registration requires the designated operator address and a random invite. Never reuse a personal password.

## Prepare

1. Create an empty Neon branch or project named meritloom-staging. Verify that it contains no user data and that its endpoint differs from development and tests. Save pooled and direct URLs separately in a secret manager.
2. Give only the migration shell the direct URL as MERITLOOM_MIGRATION_URL. Confirm the endpoint in Neon before running commands. From api/ run `uv sync --locked`, `uv run alembic upgrade head` and `uv run alembic current`. Expect 0009. Remove that shell override afterward.
3. In Resend verify a sender domain, create a sending-only key and designate an inbox you control. Do not send mail to other recipients.
4. Check the exact candidate SHA passed GitHub Actions including Docker. In Render select the private repository and render.yaml on staging. Review the [Blueprint reference](https://render.com/docs/blueprint-spec) and [free service limits](https://render.com/docs/free). Stop if any charge or upgrade is offered.
5. Set MERITLOOM_DATABASE_URL to the staging pooled URL. Set MERITLOOM_SENDER and MERITLOOM_RESEND_KEY from Resend, MERITLOOM_STAGING_EMAIL to the test inbox and MERITLOOM_STAGING_INVITE to a unique random 32-byte URL-safe secret. Set MERITLOOM_ORIGIN to the exact HTTPS origin without a trailing slash. If the assigned hostname differs, correct the origin before any registration. Never copy api/.env into the service. The interview and local tailoring need no AI credentials.

## Smoke test

Check the HTTPS certificate and GET /api/health and /api/ready for 200. Check /admin/ returns 401 without a session. Confirm ordinary signup returns 403. Use a trusted local API client with history and logging disabled. POST /api/auth/register with the exact Origin, X-Meritloom set to 1 and X-Staging-Invite from the secret manager. Supply JSON fields email and password for the operator. Expect 201. Rotate the invite afterward.

Sign in at /account/ and request verification. Confirm delivery, open the link once and verify replay fails. Complete the interview with fictional facts, approve, tailor against a synthetic posting and save a version. Restart the service. Verify the same version and download both PDF and Word. Test password recovery and revocation of the original session. Check logs for sensitive data without copying them.

## Rehearse recovery

Record the deployment SHA, database revision and last known good restore point before any migration. Create an isolated restore branch from that point within the included allowance. Verify version counts and the synthetic document against the source using a separate test instance. Never overwrite the original branch. If a release fails, suspend writes and redeploy the last compatible SHA. For incompatible schema changes switch only to a verified restore branch after reviewing any writes since the snapshot. Repeat the smoke tests.

Record the deployment ID, UTC test times, status codes, cold start time, memory peak, build minutes, bandwidth, Neon compute and storage, Resend usage and restore result. Omit all emails, links with tokens, headers and document contents. Delete the synthetic test account after testing. Suspend the service when idle.
