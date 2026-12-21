# Meritloom staging

## Live verification on 2026-12-21 UTC

[Open the synthetic demo](https://meritloom-staging.onrender.com/). The private staging branch at `37b96c0` passed [GitHub Actions](https://github.com/BigOTF/meritloom/actions/runs/50775405245), including Docker. Render deployed the free Docker service through its API using the blueprint settings. Automatic deployment is disabled. No AI keys were supplied.

- Initial deployment `dep-dckfvi6gekts7397d0m0` ran 10:30:32–10:32:32. The first health request took 11.74 seconds during rollout. The pinned redeploy after invite rotation `dep-dckg256gekts7397l5eg` ran 10:36:05–10:37:00. HTTPS returned 200 for home, import, editor, dashboard chat, health and readiness. Anonymous admin access returned 401 and uninvited signup returned 403.
- Synthetic guest text extraction, approval and tailoring succeeded. PDF returned 200 and a second export returned 402. An invited operator completed an interview, saved a resume, then reopened version 1 after a service restart. PDF and DOCX signatures and no-store headers passed. Logout revoked access. The temporary account was deleted and its absence verified. No tested sensitive patterns appeared in the 100 recent log lines sampled.
- Alembic reached 0010 on an empty, separate Neon Free project. A timestamp restore at 10:33:20 passed readiness on a separate app instance and both version records matched the source exactly. The rehearsal branch was removed and the source remained intact.
- Peak sampled instance memory was 137,785,340 bytes. PostgreSQL reported 8,544,256 database bytes. Render bandwidth samples were empty and Neon compute counters had not populated. Check the usage dashboards again before production. Deployment durations above include rollout and are not billed build minutes.

Use synthetic career data only. The site and guest trial are public. Registration requires the designated operator address and a random invite. Never reuse a personal password.

## Prepare

1. Create an empty Neon branch or project named meritloom-staging. Verify that it contains no user data and that its endpoint differs from development and tests. Save pooled and direct URLs separately in a secret manager.
2. Give only the migration shell the direct URL as MERITLOOM_MIGRATION_URL. Confirm the endpoint in Neon before running commands. From api/ run `uv sync --locked`, `uv run alembic upgrade head` and `uv run alembic current`. Expect 0010. Remove that shell override afterward.
3. Designate one operator email as a login identifier. This service sends no mail.
4. Check the exact candidate SHA passed GitHub Actions including Docker. In Render select the private repository and render.yaml on staging. Review the [Blueprint reference](https://render.com/docs/blueprint-spec) and [free service limits](https://render.com/docs/free). Stop if any charge or upgrade is offered.
5. Set MERITLOOM_DATABASE_URL to the staging pooled URL. Set MERITLOOM_STAGING_EMAIL to the test inbox and MERITLOOM_STAGING_INVITE to a unique random 32-byte URL-safe secret. Set MERITLOOM_ORIGIN to the exact HTTPS origin without a trailing slash. If the assigned hostname differs, correct the origin before any registration. Never copy api/.env into the service. The interview and local tailoring need no AI credentials.

## Smoke test

Check the HTTPS certificate and GET /api/health and /api/ready for 200. Check /admin/ returns 401 without a session. Confirm ordinary signup returns 403. Use a trusted local API client with history and logging disabled. POST /api/auth/register with the exact Origin, X-Meritloom set to 1 and X-Staging-Invite from the secret manager. Supply JSON fields email and password for the operator. Expect 201. Rotate the invite afterward.

Try a fresh guest session. Confirm the first export succeeds and the next asks for a login. Sign in at /account/. Complete the interview with fictional facts, approve, tailor against a synthetic posting and save a version. Restart the service. Verify the same version and download both PDF and Word. Sign out and confirm the original session is revoked. Check logs for sensitive data without copying them.

## Rehearse recovery

Record the deployment SHA, database revision and last known good restore point before any migration. Create an isolated restore branch from that point within the included allowance. Verify version counts and the synthetic document against the source using a separate test instance. Never overwrite the original branch. If a release fails, suspend writes and redeploy the last compatible SHA. For incompatible schema changes switch only to a verified restore branch after reviewing any writes since the snapshot. Repeat the smoke tests.

Record the deployment ID, UTC test times, status codes, cold start time, memory peak, build minutes, bandwidth, Neon compute and storage and restore result. Omit all emails, links with tokens, headers and document contents. Delete the synthetic test account after testing. Suspend the service when idle.
