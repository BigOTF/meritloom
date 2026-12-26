# Meritloom public beta release

## Local candidate · 26 December 2026

The redesign remains on the local staging branch at the owner's request. Both hosted services are unchanged. The checks in the README exercise a local production build, synthetic imports and exports and mocked browser flows. They do not exercise hosted storage or paid services. The evaluation runner without predictions checks the fixtures only.

If publication is authorized later, review changes since the deployed commit, confirm free capacity, run private CI and the disposable database checks, then verify the pinned candidate on staging. Repeat the guest and owner checks below before promoting that same application code. Keep the current production commit as the rollback target. No database migration was introduced by the redesign.

## Previous hosted release

[Meritloom](https://meritloom.onrender.com/) runs [verified main revision 53d5a90](https://github.com/BigOTF/meritloom/actions/runs/50784483825). Deployment `dep-dckgcartqb8s73ceo9ag` went live on 2026-12-21 at 10:59:58 UTC with separate Neon Free storage at Alembic revision 0010 and pooled TLS access. Keep manual deployment and the exact HTTPS origin. Never copy the development environment file.

The owner approved the synthetic matching review. Public HTTPS checks passed for home, import, account, chat, editor, health and database readiness. The initial request took 45.73 seconds during rollout. Guest export returned 200 then 402. Registration preserved the guest document through logout and login. PDF and DOCX downloads, Groq extraction and a sourced Tavily explanation passed. Another account received 404 for the document and export. Admin access returned 401 anonymously and 403 for the ordinary account. Both disposable accounts were deleted and their sessions rejected. No tested sensitive patterns appeared in the 100 sampled log lines.

The service inherits workspace failure emails and checks /api/ready. Alert configuration was verified without triggering an outage. Restart persistence and point-in-time recovery were rehearsed on staging with identical application code. There is no earlier production deployment to roll back to on this first release.

## Release review

- Use the [Render free service](https://render.com/docs/free) for a best-effort beta only. Expect idle spin-down and cold starts. Check shared workspace instance hours, bandwidth and build minutes. Review the [Neon plan](https://neon.com/pricing) and actual restore window before relying on point-in-time recovery. No paid upgrades are authorized.
- Keep Gemini disabled on the unrestricted site. [Google’s terms](https://ai.google.dev/gemini-api/terms) restrict free access in certain regions and restrict audiences by age. Check [Groq data handling](https://console.groq.com/docs/your-data) before enabling optional matching. Inference can include abuse monitoring. [Tavily](https://www.tavily.com/privacy) receives a skill lookup query when the user requests a definition. Check provider billing and limits before enabling keys. Preserve local fallback and never send an entire resume to a glossary service.
- Guest cleanup runs on guest creation in bounded batches after seven days. Signed-in content persists until deleted. Deletion from the live database does not instantly erase historical restore points. Review the privacy notice, deletion practices and support process before inviting broad adoption.
- The Render workspace has failure email notifications enabled. Confirm the new service inherits them. Check health and database readiness, restart recovery, public registration, sign-in, cross-account denial, logout, guest export limits and both document formats with disposable data. Verify cleanup. Review aggregate metrics without saving personal data.
- Before each release record the current good commit, environment and database revision. On failure suspend writes. Roll back to the last compatible build or suspend the first release. For database recovery create a separate restore branch, compare schema and document versions, reconcile intervening writes and only then switch the runtime URL. Repeat smoke checks before resuming traffic.
