# Career assistant engineering guide

This is the single source of truth for project scope, working agreements, decisions and progress. If files disagree, inspect the repository, trust observed behavior and correct this guide. Meritloom is the working name. Steps 0 through 35 are authorized in sequence.

## Status

- Done — steps 0 through 28 and revisions 26a through 26ab and 28a through 28j.
- In progress — no active implementation.
- Up next — 29, saved jobs and application tracking.
- Handoff notes — 28a through 28j remain local. Public beta https://meritloom.onrender.com runs 53d5a90 from main. Synthetic staging runs 37b96c0. Both are manually deployed. Monitor shared free limits. See docs/production.md.

## Scope

The latest user request removes transactional mail, verification and email recovery from the product and release gates. Earlier mail steps describe historical work only. Admin access still requires manual operator verification.

Help people turn a resume or an interview into an approved, reusable career record and use it to apply for specific jobs. Deliver a complete path from either entry point through evidence-backed tailoring, transparent analysis, editing and machine-readable downloads. Support students, first-time applicants, graduates, career changers and experienced professionals. Add broader career tools after the core release. Never promise ATS acceptance or hiring outcomes.

## Working agreement

1. Inspect status, existing names, exports, tests and conventions before edits. Preserve owner changes. Review owner implementations and suggest minimal fixes. Stay within one step.
2. Before implementing each step expand its numbered entry here with goal, file paths, function signatures, data structures, edge cases, tests and exact verification commands with working directories. Mark inapplicable fields with reasons. Record the current step in Status.
3. Run Python commands inside api/ with uv and frontend commands inside web/ with npm or npx. Use npx create-next-app . exclusively to create Next.js in an empty web/. Run repository operations from root. No root src/, root Python files or frontend under api/. Create directories on demand.
4. After each step run its checks and both configured linters. Standard gates once available are uv run ruff check ., uv run ruff format --check . and uv run pytest from api/, npm run lint, npm run typecheck and npm run test from web/. Add npm run build and npm run test:e2e for UI and release changes. Record unavailable pre-scaffold checks explicitly. Missing required tests, credentials for required live checks or failures block completion. Fix and rerun.
5. Review staged diff and secret exposure. Tick only verified work, refresh all Status fields, append dated Log with verification outcomes, record decisions and update README as relevant. Commit each step separately with a meaningful message before advancing. Verify clean status or account for unrelated changes. Never add an assistant contributor or co-author.
6. “Next” authorizes exactly one pending step, then summarize and stop. For multiple requested steps repeat sequentially. No external publication or paid commitments without authorization. Explain costs first.

## Architecture and conventions

- Root holds AGENTS.md, README.md, .gitignore and deployment/CI configuration as needed. README tracks actual architecture, setup, credentials, screenshots with synthetic data, tests, measured evaluations and deployment status. Never claim planned features are live.
- api/ uses Python 3.12, uv, pyproject.toml, uv.lock, FastAPI, Pydantic, SQLAlchemy, Alembic and Neon PostgreSQL from the first database operation. Use pooled runtime connections and a separate migration connection. No SQLite substitute. Keep migrations, tests and evaluation alongside app/.
- api/app/main.py assembles routes and middleware. Thin routes validate schemas and call services. Repositories own database queries, services own transaction boundaries. Separate models, db, security, config, agents and versioned prompts. Add constants and utils only for genuine shared needs. Use typed functions, snake_case, explicit errors, UTC timestamps, stable IDs, constraints and atomic writes. Test with pytest and httpx.
- web/ uses Next.js App Router, strict TypeScript, Tailwind CSS, Framer Motion and Lucide React. Organize app, components, hooks, lib, types, constants, utils, styles, public and e2e as needed. PascalCase components, camelCase functions, typed OpenAPI client, accessible semantic controls. Keep domain rules on the server. Consult installed Next.js guides in web/node_modules/next/dist/docs for framework changes. Ignore the generated web/AGENTS.md in version control. Vitest and Playwright cover behavior.
- Use a modular monolith. Prefer a static Next.js export served alongside /api by one Dockerized Render service for a same-origin demo. Use fixed app routes and authenticated client data requests. Never embed private data in builds. Check static compatibility early. All authorization lives in FastAPI. GitHub Actions tests both projects. Persist state in Neon, never rely on local disk between requests.
- Core relationships — User owns Profile, Job and Resume. Draft facts carry source references and approval state. ProfileRevision freezes approved facts. ResumeVersion references a revision, job snapshot and ordered sections with claim-to-fact links. Suggestions are separate from accepted content. Persist bounded interview checkpoints, analysis versions, usage counters and sanitized operational events. Use optimistic concurrency and idempotent retries.

## Security and AI requirements

- Never commit credentials, actual environment files, private data or real resumes. Only placeholder .env.example templates. Document credential acquisition at each integration. Keep provider keys server-side. No private payloads, prompts, tokens or contact details in logs, analytics, traces or test artifacts.
- Use Argon2id, revocable opaque sessions with hashed tokens, secure HttpOnly SameSite cookies, CSRF and origin checks, restrictive CORS, rate limits and manual admin verification. Scope every query and download to its authenticated owner. Deny admin access by default and verify role on every admin endpoint. Audit privileged actions. Test cross-user access and deletion including derived data.
- Validate file signatures, type, size, archive expansion, page count and processing time. Isolate parsers, discard temporary files on all exits, reject encrypted or unsupported content safely. Never execute embedded content or fetch document links. Treat postings and model output as untrusted. Escape rendered output.
- LangChain adapters behind one model gateway for Groq and Gemini. LangGraph orchestrates explicit typed nodes and approval pauses. No autonomous tools for untrusted content. Separate instructions from data, minimize and redact inputs, review provider terms and obtain informed consent. Never fall back to a provider outside the user's permitted set.
- Validate structured outputs with Pydantic. Bound context, output tokens, timeouts, retries and per-user quotas across providers. Cache only where justified with owner, input revision, model and prompt version in keys, expiry and deletion. Use approved facts as long-term memory and bounded summaries for conversation. Start with relational retrieval. Require measured retrieval gains before pgvector.
- Models propose changes only. Verify evidence IDs, dates, quantities, credentials, employers and meaning. Block unsupported claims, ask for clarification or omit. Revalidate edits and distinguish user assertions. Never promote tailored content to the master without explicit approval. Use deterministic calculations, publish scoring rules and expose uncertainty.

## Numbered implementation plan

Each entry includes its acceptance check in addition to the working agreement. Expand only the active entry before coding.

### MVP — complete application and deployment

Step 28 execution details — Update AGENTS.md, README.md and docs/production.md for domain, costs, retention, monitoring, backups, rollback and measured provider results. No new runtime functions or schema expected. Verify synthetic matching and independent review, outage recovery, guest limits, owner access, sign-in, exports and deletion. From api/ run uv run python -m evaluation.release, uv run ruff check ., uv run ruff format --check ., uv run pytest, uv run alembic upgrade head and uv run alembic current only on the dedicated production endpoint. From web/ run npm run lint, npm run typecheck, npm test, npm run build and npm run test:e2e. Verify gh run view --exit-status for the candidate and check HTTPS and alerts.

- [x] 0. Initialize Git after approval, add ignore rules, guide and README baseline. Verify repository root, ignored secrets, trackable example files and staged contents.
  - Goal and files — establish main, AGENTS.md, README.md and .gitignore. No functions or data structures.
  - Edge cases and tests — nested secrets must stay ignored while examples remain trackable. No application linters yet.
  - Verify from root with git rev-parse --show-toplevel, git check-ignore -v api/.env web/.env.local, git ls-files --others --ignored --exclude-standard, git diff --cached --check and git diff --cached --name-only.
- [x] 1. Scaffold uv API, settings, health endpoint, Ruff and pytest. Verify clean locked install, health response and safe invalid configuration errors.
  - Goal — typed liveness endpoint. Files api/pyproject.toml, uv.lock, .python-version, .env.example, app/{main,config/settings}.py, tests/test_health.py and README.md.
  - create_app(settings: Settings | None = None) -> FastAPI and health() -> Health. Settings restrict environment, Health has literal status.
  - Test valid JSON and rejection of unknown environments without leaking values. From api/ run uv sync --locked, uv run ruff check ., uv run ruff format --check . and uv run pytest.
- [x] 2. Connect Neon, set up SQLAlchemy, Alembic and isolated test database. Document Neon console connection setup. Verify upgrade, downgrade and re-upgrade on a disposable branch, transaction rollback and readiness failure.
  - Goal — Neon engine, rollback-safe sessions, /api/ready and migration lifecycle. Edit api/app/{config/settings,main,db/session}.py, api/.env.example, pyproject.toml, uv.lock, alembic.ini, migrations/, tests/test_database.py and README.md.
  - build_engine(url: SecretStr) -> Engine, session_scope(engine: Engine) -> Iterator[Session], ready() -> Health. Use secret URLs and SQLAlchemy metadata. No product tables until their steps.
  - Test absent configuration, insecure URLs, database outage, isolated migration cycle and rollback. From api/ run uv sync --locked, uv run ruff check ., uv run ruff format --check ., uv run pytest and uv run pytest --live-neon tests/test_database.py. Live test requires an isolated Neon endpoint.
- [x] 3. Define visual identity and design system before frontend implementation. Specify typography, palette, spacing, layout, motion, focus, responsive document preview and component states. Verify contrast, keyboard flows and small-screen wireframes.
  - Define visual tokens, keyboard order and mobile layouts in DESIGN.md and link README. No runtime signatures. Token data maps semantic roles to colors and sizes.
  - Verify 320px and desktop space budgets, focus restoration, long text, reduced motion and WCAG contrast via sRGB luminance calculation. From root run git diff --check. From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest.
- [x] 4. Scaffold Next.js with npm, configure strict checks, Vitest, Playwright and static build. Verify clean install, route refresh, test discovery and production export.
  - Create web/ with npx create-next-app ., update app/layout.tsx, app/page.tsx, app/globals.css, next.config.ts, package files, vitest.config.mts, playwright.config.ts and tests. Page() returns JSX, metadata stores title and description.
  - Test title, static route reload and build without remote fonts. From web/ run npm ci, npm run lint, npm run typecheck, npm run test, npm run build and npm run test:e2e. Run standard API gates.
- [x] 5. Establish Docker packaging, same-origin routing, typed API contract and GitHub Actions. Verify clean image build, API errors, deep links, contract drift detection and CI on a clean checkout.
  - Dockerfile, .dockerignore, .github/workflows/ci.yml, api/app/main.py, api/tests/test_static.py, web/lib/api.ts and contract tests, README. mount_web(app: FastAPI, directory: Path) -> None and createClient<paths>() via openapi-fetch. Health shape and OpenAPI contract snapshot.
  - Check missing assets, nested pages, error JSON and drift. Run standard API and web gates, docker build -t meritloom . and docker run -d -p 8000:8000 meritloom in CI. Verify gh run view --exit-status with the candidate run ID.
- [x] 6. Build design primitives, navigation and landing page with both entry paths and account benefits. Verify keyboard and touch interaction, dropdowns, outside click, Escape, focus return, reduced motion, skeletons, errors and responsive screenshots.
  - Build web/app/{page.tsx,globals.css}, components/Landing.tsx and e2e/home.spec.ts. Landing() returns JSX, path state is upload or interview, sample switches original and tailored text. Test navigation, modal dismissal, keyboard restoration, narrow touch, reduced motion and screenshots. Keep future flows explicitly preview-only.
  - From web/ run npm run lint, npm run typecheck, npm test, npm run build and npm run test:e2e. From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest.
- [x] 7. Implement registration, login, logout, session revocation and owner dependencies. Verify hashing, expiry, rotation, CSRF, throttling and two-user denial tests.
  - Add api/app/{routes/auth,security/session}.py, migrations/versions/0002_auth.py, tests/test_auth.py, update config, main, tests/conftest.py, migration checks, dependencies, web/lib/schema.ts. Credentials(email,password), Account(id,email,verified), current_user(request,db) -> Account and issue_session(response,db,user_id) -> None. PostgreSQL users, sessions and throttle counters.
  - Test rotation, expiry, bad passwords, hashing, cross-account requests, CSRF and throttling. From api/ run uv run pytest --live-neon, uv run ruff check ., uv run ruff format --check ., uv run alembic upgrade head and uv run python -m app.contract. From web/ run npm run contract, npm run lint, npm run typecheck and npm test.
- [x] 8. Integrate Resend verification and recovery, account UI and account deletion. Document domain verification and key setup. Verify token replay prevention, generic responses, mail failure, session invalidation and deletion.
  - Add api/app/routes/account.py, migration 0003_mail.py, tests/test_account.py, config and router mounts. Add web/app/account/page.tsx, styles, home links, schema and browser tests. send_link(settings,email,kind,token) -> bool, consume(data,db) -> None. Hashed one-use tokens expire in 30 minutes. Require password to delete.
  - Verify generic recovery, simulated Resend success/failure, expiry, replay, session revocation, erasure and keyboard forms. Run uv run pytest --live-neon, uv run ruff check ., uv run ruff format --check ., uv run alembic upgrade head and uv run python -m app.contract from api/. From web/ run npm run contract, npm run lint, npm run typecheck, npm test, npm run build and npm run test:e2e.
- [x] 9. Implement career facts, source references, drafts, revision approval and profile CRUD. Verify incomplete dates, overlapping roles, conflicting edits, ownership and immutable revision history.
  - Add api/app/routes/profile.py, schemas/profile.py, migrations/versions/0004_profiles.py and tests/test_profile.py. Update main, migration checks and web/lib/schema.ts. read_profile(user,db) -> Profile, save(draft,user,db) -> Profile, approve(version,user,db) -> Profile. Contact and typed career facts with stable IDs, evidence references, partial dates and optimistic version.
  - Exercise overlaps, impossible ranges, owner isolation, conflicts, revision preservation, deletion. Run uv run pytest --live-neon, uv run ruff check ., uv run ruff format --check ., uv run python -m app.contract and uv run alembic upgrade head from api/. From web/ run npm run contract, npm run lint, npm run typecheck and npm test.
- [x] 10. Build dashboard and manual profile review editor for contact, education, employment, projects, certifications, skills, achievements and goals. Verify empty, partial, correction, approval and reload flows.
  - Build web/app/dashboard/page.tsx, web/components/ProfileEditor.tsx, styles, account and home links, web/e2e/profile.spec.ts and README screenshots. Dashboard() and ProfileEditor() return JSX. Use generated Profile, Contact and Fact types for form state, explicit draft save, preview and approval.
  - Verify empty state, partial dates, corrections, conflict and signed-out behavior, approval, persistence and mobile. From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest --live-neon. From web/ run npm run lint, npm run typecheck, npm test, npm run build and npm run test:e2e. Verify CI after push.
- [x] 11. Create synthetic AI evaluation fixtures, expected evidence and deterministic runner. Verify reproducible metrics, malicious input cases, diverse experience levels and deliberately failing examples.
  - Build api/evaluation/{cases.json,runner.py}, api/tests/test_evaluation.py and README. load_cases() -> list[Case], evaluate(case: Case, claims: list[Claim]) -> Metrics. Each labeled claim has a field, value and exact source excerpt.
  - Test omissions, invented metrics, duplicates, invalid evidence, malicious instructions, empty sets and repeatability. From api/ run uv run python -m evaluation.runner, uv run ruff check ., uv run ruff format --check . and uv run pytest. From web/ run npm run lint, npm run typecheck and npm run test.
- [x] 12. Build gateway, provider adapters, prompt registry, quotas, redaction and sanitized telemetry. Document Groq console and Google AI Studio keys. Verify mocked timeouts, malformed output, concurrent quotas, consent restrictions, fallback and synthetic live smoke tests.
  - Build app/services/gateway.py, app/prompts/registry.py, app/repositories/usage.py, migrations/versions/0005_usage.py, config/settings.py, tests/test_gateway.py, tests/test_database.py, pyproject.toml, uv.lock, .env.example and README. Gateway.generate(user_id: UUID, task: str, data: str, allowed: tuple[str,...], schema: type[T]) -> T. Versioned prompt registry, typed replies and atomic per-user daily attempt reservations.
  - Mock timeout, bad output, redaction, consent denial, limits and fallback. Verify concurrent reservations on Neon and one synthetic call per provider. From api/ run uv run ruff check ., uv run ruff format --check ., uv run pytest, uv run pytest --live-neon and uv run python -m app.services.gateway. From web/ run npm run lint, npm run typecheck and npm run test.
- [x] 13. Add validated PDF, DOCX and text ingestion using a license-reviewed PDF parser and python-docx. Verify synthetic files, malformed archives, oversized and scanned inputs, paste fallback and cleanup.
  - Implement api/app/services/ingest.py, routes/ingest.py, main.py, dependencies, tests/test_ingest.py, web/lib/schema.ts. extract(name: str, data: bytes) -> str. Authenticated raw uploads, 5 MiB and 12 pages, bounded child process, no permanent files.
  - Test mislabeled or encrypted files, blank scans, path traversal, ZIP expansion, paste, synthetic PDF and DOCX and timeouts.
  - Run from api/ uv run ruff check ., uv run ruff format --check ., uv run pytest and uv run python -m app.contract. From web/ run npm run contract, npm run lint, npm run typecheck and npm run test. For UI changes run npm run build and npm run test:e2e.
- [x] 14. Build extraction graph and import review flow. Parse, normalize, attach source spans, validate and pause for approval. Measure field precision and recall, verify corrections and prevent silent saves.
  - Add api/app/agents/extraction.py, routes/extraction.py, tests/test_extraction.py, prompt registry, profile schema, main and dependencies. Add web/app/import/page.tsx, navigation, web/lib/schema.ts and browser checks. extract(text: str, classify: Callable) -> Extraction uses numbered excerpts and local contacts. Return draft facts with evidence for correction and separate approval.
  - Test forged indexes, instruction lines, contact filtering, duplicates, field precision and recall, rejection and review before merge.
  - Run from api/ uv run ruff check ., uv run ruff format --check ., uv run pytest and uv run python -m app.contract. From web/ run npm run contract, npm run lint, npm run typecheck and npm run test. For UI changes run npm run build and npm run test:e2e.
- [x] 15. Build adaptive interview graph and chat UI with one question per turn, optional prompts for overlooked achievements and resumable checkpoints. Verify skipped topics, no employment, branching, duplicate submissions and restart recovery.
  - Implement api/app/agents/interview.py, routes/interview.py, main, profile schema, prompts, migration 0006_interview, tests/test_interview.py and test_database.py. Add web/app/interview/page.tsx, navigation, schema and e2e. advance(history: list[Turn]) -> Question|None selects next topic. Save bounded answers and skips with an optimistic cursor. Use optional provider for a follow-up, never for creating facts.
  - Test skipped work, student branches, restart, duplicate answers, correction and approval pause. From api/ run uv run pytest --live-neon and uv run alembic upgrade head.
  - Run from api/ uv run ruff check ., uv run ruff format --check ., uv run pytest and uv run python -m app.contract. From web/ run npm run contract, npm run lint, npm run typecheck and npm run test. For UI changes run npm run build and npm run test:e2e.
- [x] 16. Build job intake and analysis graph for title, company, required and preferred skills, duties, experience and keywords. Verify source excerpts, ambiguous requirements, injection resistance and deletion.
  - Add app/agents/jobs.py, routes/jobs.py, prompts, migration 0007_jobs, tests/test_jobs.py, main and contract. analyze(description: str, classify: Callable | None) -> list[Requirement]. Job input has optional company/title, required and preferred terms, responsibilities, experience and keywords tied to verbatim evidence.
  - Test ambiguous wording, injected instructions, non-source claims, ownership and deletion. From api/ run uv run pytest --live-neon tests/test_jobs.py tests/test_database.py and uv run alembic upgrade head.
  - Run from api/ uv run ruff check ., uv run ruff format --check ., uv run pytest and uv run python -m app.contract. From web/ run npm run contract, npm run lint, npm run typecheck and npm run test. For UI changes run npm run build and npm run test:e2e.
- [x] 17. Retrieve approved facts, match skills and generate targeted follow-ups. Verify synonyms, negations, missing qualifications, skipped answers and approval before profile updates.
  - Add api/app/agents/matching.py, api/app/routes/matching.py, api/tests/test_matching.py, main and schema. match(job: Job, facts: list[Fact]) -> list[Match] maps requirement indexes to evidence IDs and optional questions. retrieve(job_id,user,db) -> Context loads only the latest approved revision. Suggest draft answers without modifying the profile.
  - Test aliases, word boundaries, learning, negation, skipped follow-ups and stale revisions. From api/ run uv run pytest tests/test_matching.py --live-neon.
  - Run from api/ uv run ruff check ., uv run ruff format --check ., uv run pytest and uv run python -m app.contract. From web/ run npm run contract, npm run lint, npm run typecheck and npm run test. For UI changes run npm run build and npm run test:e2e.
- [x] 18. Implement versioned analysis rubric and quality graph. Report keyword coverage, semantic relevance, required/preferred matches, experience, gaps, structure, readability, formatting, weak bullets, measurable results, grammar, clarity, repetition and contact completeness. Verify hand-calculated fixtures, missing denominators, semantic calibration and evidence for each recommendation.
  - Add api/app/agents/quality.py, routes/quality.py, main, prompts, tests/test_quality.py and TS schema. evaluate(job: Job, content: Content) -> Report computes versioned ratio signals, concept cosine and issue records with fact IDs. Optional structured AI flags only for quoted phrases.
  - Check known ratios, undefined signals, concept similarity ordering, fabricated AI excerpts and contact omissions.
  - Run from api/ uv run ruff check ., uv run ruff format --check ., uv run pytest and uv run python -m app.contract. From web/ run npm run contract, npm run lint, npm run typecheck and npm run test. For UI changes run npm run build and npm run test:e2e.
- [x] 19. Build tailoring and factual validation graph with immutable baseline and proposed bullet changes. Verify fabricated numbers, altered dates, exaggerated responsibility, invalid citations, rejection paths and unchanged profile.
  - Add api/app/agents/tailoring.py, routes/tailoring.py, main, prompts, tests/test_tailoring.py, README and web/lib/schema.ts. tailor(context: Context, suggest: Callable | None) -> Comparison returns snapshots, two reports and a fact-linked change list. Reject stale profile revisions.
  - Test unsupported metrics, titles, role inflation, invalid IDs, date changes, negations, unchanged baseline and fallback. Run uv run pytest --live-neon tests/test_tailoring.py from api/.
  - Verify in api/ with uv run ruff check ., uv run ruff format --check ., uv run python -m app.contract and uv run pytest. In web/ run npm run contract, npm run lint, npm run typecheck and npm run test.
- [x] 20. Build job workspace with interactive before/after breakdowns, source links, missing evidence and follow-ups. Verify identical rubric and job for both versions, score explanations, keyboard use and unavailable signals.
  - Build web/app/jobs/{page.tsx,jobs.css}, web/components/MatchReport.tsx, dashboard navigation, web/e2e/jobs.spec.ts and README. JobsPage() and MatchReport({context,comparison}) render typed snapshots and evidence links. Use the saved job ID in a fragment to resume locally. Review a follow-up through ProfileEditor before saving or approving.
  - Check job and rubric consistency, missing denominators, source navigation, skip and correction, narrow layouts, signed-out errors and keyboard controls. In web/ run npm run build and npm run test:e2e. In api/ run uv run pytest --live-neon.
  - Verify in api/ with uv run ruff check ., uv run ruff format --check ., uv run python -m app.contract and uv run pytest. In web/ run npm run contract, npm run lint, npm run typecheck and npm run test.
- [x] 21. Implement document versions, section and bullet edits, autosave and deletion. Verify stale writes, duplicate saves, restore, concurrent tabs, ownership and cascade cleanup.
  - Add api/app/{schemas/document,repositories/documents,routes/documents}.py, main, migration 0008, tests/test_documents.py, migration test, web/lib/schema.ts and README. create(job_id, revision, request_id) -> Document, save(id, Edit) -> Document, restore(id, Restore) -> Document, owner-scoped list/history/read/delete. Persist ordered sections and fact-linked bullets with template, immutable baseline and approved revision.
  - Verify stale and duplicate writes, restore without rewriting history, unknown citations, deletion and two-user isolation. Run uv run pytest --live-neon tests/test_documents.py tests/test_database.py and uv run alembic upgrade head from api/. UI autosave wiring follows in step 22.
  - Verify in api/ with uv run ruff check ., uv run ruff format --check ., uv run python -m app.contract and uv run pytest. In web/ run npm run contract, npm run lint, npm run typecheck and npm run test.
- [x] 22. Build live editor with original comparison, highlighted suggestions, individual acceptance, rejection, undo and redo, draggable sections and keyboard alternatives. Verify persistence, conflict recovery, focus and mobile preview.
  - Add web/app/editor/{page.tsx,editor.css}, components/ResumeEditor.tsx, hooks/useDraft.ts, e2e/editor.spec.ts. Update jobs and dashboard links. useDraft(document: Document) manages Body undo/redo and serialized debounced saves. ResumeEditor renders original, editable proposal decisions, order, preview and history.
  - Test save during typing, conflicts, retry, undo/redo, accept/reject, restore, pointer/keyboard movement and narrow layout. In web/ run npm run build and npm run test:e2e.
  - Verify in api/ with uv run ruff check ., uv run ruff format --check ., uv run python -m app.contract and uv run pytest. In web/ run npm run contract, npm run lint, npm run typecheck and npm run test.
- [x] 23. Add two single-column templates, shared layout rules, PDF and editable DOCX downloads. Verify independent text extraction, reading order, Unicode, links, page breaks, one and multiple pages, overflow and private download headers.
  - Add api/app/services/exports.py, routes/exports.py, main, dependencies and tests/test_exports.py. Update ResumeEditor, editor styles, tests, contract and Dockerfile. render(body: Body, kind: str) -> bytes uses common ordered blocks in Classic and Modern. Version-bound downloads require owner session.
  - Test text extraction, accented text, safe links, long unbroken strings, multiple pages, headers and ownership. In api/ run uv run pytest --live-neon tests/test_exports.py. In web/ run npm run build and npm run test:e2e.
  - Verify in api/ with uv run ruff check ., uv run ruff format --check ., uv run python -m app.contract and uv run pytest. In web/ run npm run contract, npm run lint, npm run typecheck and npm run test.
- [x] 24. Build protected /admin and aggregate events for registrations, active users, uploads, generations, exports, model comparison, tokens, latency, failures, evaluation results, trends and health. Verify seeded totals, redaction and direct URL/API denial for ordinary users.
  - Add migration 0009_admin, api/app/{routes/admin,repositories/metrics}.py, update security, main, ingestion, tailoring, exports, tests/test_admin.py, test_database, schema and web/app/admin/page.tsx and e2e/admin.spec.ts. metrics(db) -> Metrics returns aggregate counts, daily usage, provider statistics, latest evaluations and health. Only verified administrators may load the page or API.
  - Verify 401/403, seeded counts, audit events and no contact data. Run uv run pytest --live-neon tests/test_admin.py tests/test_database.py and uv run alembic upgrade head in api/. In web/ run npm run build and npm run test:e2e.
  - Verify in api/ with uv run ruff check ., uv run ruff format --check ., uv run python -m app.contract and uv run pytest. In web/ run npm run contract, npm run lint, npm run typecheck and npm run test.
- [x] 25. Run release evaluations across providers and prompts. Freeze thresholds before held-out runs. Report extraction, matching, unsupported claims, injection failures, latency, tokens and human review. Block release on any accepted unsupported claim in the suite. Verify regression detection and publish measured results.
  - Add api/evaluation/release.py, tests/test_release.py and app/repositories/metrics.py plus README. run(provider: str) -> dict compares held-out synthetic facts and job evidence against labeled pairs. gate(result: dict) -> bool requires both extraction and matching precision and recall at least 90 percent, no accepted unsupported claims or injection failures and successful provider responses for extract.v1 and jobs.v1. Report attempt latency and tokens separately.
  - Test omissions, fabricated support, injection, empty output and provider failures. Run uv run python -m evaluation.release from api/. Review synthetic predictions manually and record pending independent human review before release.
  - Verify in api/ with uv run ruff check ., uv run ruff format --check ., uv run python -m app.contract and uv run pytest. In web/ run npm run contract, npm run lint, npm run typecheck and npm run test.
- [x] 26. Harden privacy, accessibility and reliability. Verify both entry paths through download, account erasure across all stores, log redaction, parser limits, keyboard and mobile journeys, dependency review and cold-start recovery.
  - Include web/hooks in .dockerignore build allowlist so the editor compiles in the release image. Verify the container in private GitHub Actions with gh run view --exit-status after pushing.
  - Harden api/app/main.py, app/db/session.py, tests/test_journeys.py, web/e2e and README. protect(request, call_next) returns private responses with defensive headers. Test synthetic profile to export payloads, dependency review, log capture, recovery after database outage and owner erasure.
  - Exercise both entry paths on disposable Neon, bounded ingestion, mobile keyboard and browser refresh. Clear owner-specific throttle keys in api/app/routes/account.py on deletion. From api/ run uv run pytest --live-neon tests/test_journeys.py and uv audit. From web/ run npm audit. In web/ run npm run build and npm run test:e2e.
  - Verify in api/ with uv run ruff check ., uv run ruff format --check ., uv run python -m app.contract and uv run pytest. In web/ run npm run contract, npm run lint, npm run typecheck and npm run test.
- [x] 26a. Offer a guest journey and one server-counted download, simplify account access and move How it works into a header dialog.
  - Update api/app/{security/session,routes/auth,routes/account,routes/exports,config/settings,repositories/metrics}.py, migration 0010, tests, web/app/{account,import,interview,jobs}, components, globals, schema, e2e, docs and staging config. guest(request,response,db) -> Account, register upgrades guest in place, login grants session-bound guest export only. Use a guest flag and atomic download counter. Registration requires 8+ characters, uppercase, lowercase, digit and symbol. Preserve legacy login.
  - Test stale and repeated downloads, upgrade, login isolation, disabled mail, modal focus and password feedback. In api/ run uv run ruff check ., uv run ruff format --check ., uv run pytest --live-neon, uv run python -m app.contract and uv run alembic upgrade head. In web/ run npm run contract, npm run lint, npm run typecheck, npm run test, npm run build and npm run test:e2e.
- [x] 26b. Replace the interview card with a responsive conversation and repair local API routing.
  - Edit web/app/interview/{page.tsx,chat.css}, e2e/interview.spec.ts, next.config.ts, api/app/main.py, tests/test_health.py and README. Interview() renders Progress history, current question, optional AI and draft. send(value: string | null) saves a single answer. connect retries guest setup. Limit localhost proxy and extra origin to development.
  - Test retry, keyboard submit, multiline, skip, reload, mobile, review and production rejection. In api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest. In web/ run npm run lint, npm run typecheck, npm run test, npm run build and npm run test:e2e. Smoke test localhost:3000/interview/ against FastAPI.
- [x] 26c. Give users a compact chat and explicit upload or paste entry. Route consented analysis automatically.
  - Edit api/app/{agents/extraction,services/gateway,routes/extraction,routes/jobs,routes/interview,routes/tailoring}.py and tests. batches(lines) yields bounded lists, extract(text,classify) reassembles validated labels with source offsets. Auto mode permits configured Groq and Gemini only when disclosed. Keep individual API restrictions and local paths.
  - Update web/app/{import,interview,jobs}, schema, e2e and README. ImportPage() handles drop, browse, paste and review with busy and error states. Interview() uses a centered chat, inline topic progress and bottom composer. Check keyboard, retry, large input, overlapping indexes, upload replacement, provider failure, consent and mobile overflow.
  - From api/ run uv run ruff check ., uv run ruff format --check ., uv run pytest, uv run pytest --live-neon tests/test_journeys.py and uv run python -m app.contract. From web/ run npm run contract, npm run lint, npm run typecheck, npm run test, npm run build and npm run test:e2e.
- [x] 26d. Keep long imports within request timeouts and allocate completion tokens per batch without summarizing evidence.
  - Edit api/app/{agents/extraction,routes/extraction,services/gateway}.py, tests/test_{extraction,gateway,journeys}.py, web/app/import/page.tsx, next.config.ts, web/lib/schema.ts, web/e2e/import.spec.ts and README. extract_page(text,classify,batch) returns content plus batch count. Preserve single-call compatibility. Cache completed pages in component memory only for the same session owner, text and mode.
  - Test invalid offsets, empty intermediate pages, output allocation, truncation, retry and no duplicate facts. From api/ run uv run ruff check ., uv run ruff format --check ., uv run pytest, uv run pytest --live-neon tests/test_journeys.py and uv run python -m app.contract. From web/ run npm run contract, npm run lint, npm run typecheck, npm run test, npm run build and npm run test:e2e. Verify a synthetic multi-batch import on localhost.
- [x] 27. Deploy a synthetic-data staging demo on Render with Neon and GitHub Actions. Document environment setup, migration procedure and rollback. Verify HTTPS, health, restart persistence, export, restore rehearsal and free-tier resource usage.
  - Prepare render.yaml, docs/staging.md, README, api/.env.example, app/config/settings.py, routes/auth.py and tests/test_staging.py. register(data,request,response,db) restricts the demo to one operator email identifier. No migration credentials at runtime.
  - Check wrong mailbox, empty configuration and deployment isolation. In api/ run uv run ruff check ., uv run ruff format --check ., uv run pytest, uv run pytest --live-neon tests/test_staging.py, uv run python -m app.contract and against staging only uv run alembic upgrade head. In web/ run npm run contract, npm run lint, npm run typecheck, npm run test, npm run build and npm run test:e2e. Verify gh run view --exit-status with the candidate ID and perform docs/staging.md live checks.
- [x] 28. Review operating costs, provider data policies, domain, retention, monitoring and backups before production approval. Deploy approved configuration, verify production smoke tests, alerts and rollback readiness. Finalize README with screenshots, evaluation report and live URL. Keep demo status until production gates pass.

### Subsequent enhancements

- [ ] 29. Add saved job library and application tracker. Verify deduplication, status history, filtering, isolation and deletion.
- [ ] 30. Add personalized cover letter graph and editor. Verify evidence, company details, unsupported claims and export.
- [ ] 31. Add interview preparation graph grounded in job and CV. Verify question relevance, evidence-linked answer guidance and bounded sessions.
- [ ] 32. Expand gap analysis into career development recommendations. Verify priorities, user goals and separation of proposed learning from earned qualifications.
- [ ] 33. Add LinkedIn profile optimization. Verify factual consistency, length constraints and user-controlled copying.
- [ ] 34. Enable multiple career profiles and richer history management. Verify switching, version comparison, restoration and no cross-profile retrieval.
- [ ] 35. Benchmark retrieval and scaling options. Adopt pgvector or background workers only when justified. Compare recall, latency, isolation and operating cost against baseline. Verify rollback.
- [ ] 36. Release enhancements through staging and production gates. Repeat evaluations, migrations, end-to-end checks, privacy review and documentation updates. Verify deployed feature smoke tests.

- [x] 26e. Refresh profile review and editing, keep save actions reachable for long imports and replace generic progress.
  - web/components/ProfileEditor.tsx, profile.css, web/app/dashboard/page.tsx and web/e2e/profile.spec.ts. ProfileEditor({initial, proposal}) keeps Profile and Content, persist(action) tracks save, approve or delete. Use Lucide, reduced-motion-aware Framer transitions and inline pending labels.
  - Test pending saves, narrow viewports, conflicts and approval. From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest. From web/ run npm run lint, npm run typecheck, npm run test, npm run build and npm run test:e2e.

- [x] 26f. Refresh typography and title controls, select months or years and distinguish current employment from missing dates.
  - api/app/schemas/profile.py Fact.end allows Present only for employment. api/tests/test_exports.py verifies validation and both exports. web/components/{ProfileEditor,ProfileFields}.tsx, profile.css, package files, lib/schema.ts, e2e/{import,profile}.spec.ts and README.md. DateField({label,value,onChange,disabled}) and SkillField({value,onChange}) retain strings and enforce the title limit.
  - Test keyboard chip removal, calendar, partial dates, current role toggle and save. From api/ run uv run python -m app.contract, uv run ruff check ., uv run ruff format --check . and uv run pytest. From web/ run npm run contract, npm run lint, npm run typecheck, npm run test, npm run build and npm run test:e2e.

- [x] 26g. Group dated roles before model batching, preserve original evidence and enlarge the work description editor.
  - api/app/agents/extraction.py split_roles(lines: list[str]) -> tuple[list[Fact], list[str]], tests/test_extraction.py. Handle wrapped ranges, bullets, boundaries, false employment labels and paginated imports. Verify the supplied PDF locally without logging private content or calling providers.
  - web/app/import/page.tsx, web/components/ProfileEditor.tsx, web/e2e/import.spec.ts and README.md. Review one title, company and multiline description per job. Allow explicit replacement of previously imported employment in the proposal, retaining manual entries.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest. From web/ run npm run lint, npm run typecheck, npm run test, npm run build and npm run test:e2e -- --workers=1.

- [x] 26h. Separate role stacks and group local resume sections.
  - api/app/agents/{extraction,matching,quality}.py, schemas/profile.py, services/exports.py, tests/test_{extraction,exports}.py and web/lib/schema.ts. Fact.stack defaults to empty, group_sections(lines) -> list[Fact]. Verify stacks, wrapped summary, ambiguous roles, grouped project bullets and export.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest. From web/ run npm run lint, npm run typecheck and npm run test. For UI run npm run build and npm run test:e2e -- --workers=1. For contracts run uv run python -m app.contract in api/ and npm run contract in web/.

- [x] 26i. Upload directly into a compact resume preview and approve with one save.
  - web/app/import/page.tsx, web/components/{ProfileEditor,ResumeEditor,MatchReport}.tsx, profile.css, e2e/import.spec.ts, README.md. review(text:string) submits local extraction only. Save a replacement Content draft and approve its returned version, with retry for interrupted approval. Verify immediate mobile preview, old imports excluded, manual content retained, optional edits and stack display.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest. From web/ run npm run lint, npm run typecheck and npm run test. For UI run npm run build and npm run test:e2e -- --workers=1. For contracts run uv run python -m app.contract in api/ and npm run contract in web/.

- [x] 26j. Chat from a saved resume directly to a downloadable tailored copy.
  - api/app/{routes/documents,repositories/documents}.py and tests/test_documents.py. generate(data: TailorRequest, user, db, request) -> Document uses a request UUID, approved revision, title, description and optional AI consent. Preserve baseline and test retry, owner access and export on isolated Neon. web/lib/schema.ts, web/app/{dashboard,editor}/page.tsx, components/{CareerChat,ProfileEditor,ResumeEditor}.tsx, chat.css, e2e and README. CareerChat({profile}) supports role first or a pasted posting, compact preview, download, comparison, applications and saved versions. Verify empty, mobile, role clarification and failure recovery.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest. From web/ run npm run lint, npm run typecheck and npm run test. For UI run npm run build and npm run test:e2e -- --workers=1. For contracts run uv run python -m app.contract in api/ and npm run contract in web/.

- [x] 26k. Unify skill and stack chips, profile loading and summary-first documents.
  - web/components/{ProfileEditor,ProfileFields,ResumeEditor}.tsx, profile.css, app/dashboard/{page.tsx,chat.css}, e2e/import.spec.ts, api/app/{agents/extraction,services/exports}.py, tests/test_{exports,extraction}.py. SkillField({items,onChange}) groups by source and splits only at top-level commas. Test nested punctuation, line wraps, deletion and loading. Verify blocks(body) puts actual summaries first in both formats and preserves user order elsewhere.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest. From web/ run npm run lint, npm run typecheck and npm run test. For UI run npm run build and npm run test:e2e -- --workers=1. For contracts run uv run python -m app.contract in api/ and npm run contract in web/.

- [x] 26l. Apply the evidence-first writing prompt and show deterministic alignment and iteration notes.
  - api/app/prompts/registry.py, agents/{tailoring,alignment}.py, routes/documents.py, repositories/documents.py, tests/test_{alignment,documents}.py, web/lib/schema.ts, components/CareerChat.tsx, app/dashboard/chat.css, e2e/chat.spec.ts and README. optimize(job, baseline, ranked, include_summary) -> tuple[Content, Alignment] uses only approved evidence and up to three passes. Generated(Document) includes alignment, grouped terms, five priorities, questions, changes and trace. Test no evidence, missing summary, unsupported numbers, bullet counts, score, retries and PDF. In api/ run uv run pytest --live-neon tests/test_documents.py.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest. From web/ run npm run lint, npm run typecheck and npm run test. For UI run npm run build and npm run test:e2e -- --workers=1. For contracts run uv run python -m app.contract in api/ and npm run contract in web/.

- [x] 26m. Polish profile review and education import.
  - Update api/app/schemas/profile.py Fact.split_education(value) for packed legacy titles, services/exports.py and tests/test_exports.py for degree round trips. Update web/components/{ProfileEditor,ProfileFields,Landing}.tsx, app/{globals.css,icon.svg}, lib/schema.ts and e2e/import.spec.ts. SkillField uses a stack dialog with cancel and multi-tag commit. Verify bullets, dates and edits.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest. From web/ run npm run lint, npm run typecheck and npm run test. For UI run npm run build and npm run test:e2e -- --workers=1. For contracts run uv run python -m app.contract in api/ and npm run contract in web/.

- [x] 26n. Clean up ATS keyword coverage and visualize rescore results.
  - Update api/app/agents/alignment.py keywords(job) and optimize(job, baseline, ranked, include_summary), tests/test_alignment.py, README.md and web/components/CareerChat.tsx, app/dashboard/chat.css, e2e/chat.spec.ts. Use grouped terms and per-pass scores, filter hiring notices and test unchanged, missing and improved coverage with narrow layouts.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest. From web/ run npm run lint, npm run typecheck and npm run test. For UI run npm run build and npm run test:e2e -- --workers=1. For contracts run uv run python -m app.contract in api/ and npm run contract in web/.

- [x] 26o. Resolve job gaps in chat before opening the final editor.
  - Add api/app/routes/documents.py answer(doc, data, user, db) and app/agents/alignment.py rescore(job, baseline, content) using confirmed per-fact evidence, versioned writes and original job terms. Update web/components/CareerChat.tsx, app/dashboard/chat.css, lib/schema.ts and README. Test gaps, negation, skip, replay, owner isolation and download in tests/test_documents.py, tests/test_alignment.py and web/e2e/chat.spec.ts. Also run uv run pytest --live-neon tests/test_documents.py from api/.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest. From web/ run npm run lint, npm run typecheck and npm run test. For UI run npm run build and npm run test:e2e -- --workers=1. For contracts run uv run python -m app.contract in api/ and npm run contract in web/.

- [x] 26p. Explain job terms and replace the overflowing resume picker.
  - Implement api/app/services/glossary.py lookup(term, key) with public vocabulary only, app/routes/documents.py, config/settings.py, .env.example, tests/test_glossary.py and README. Add web/components/GapHelp.tsx, CareerChat.tsx, app/dashboard/chat.css, lib/schema.ts and e2e/chat.spec.ts. Test offline definitions, mocked Tavily, invalid terms, keyboard selection, wrapping and dismissal.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest. From web/ run npm run lint, npm run typecheck and npm run test. For UI run npm run build and npm run test:e2e -- --workers=1. For contracts run uv run python -m app.contract in api/ and npm run contract in web/.

- [x] 26q. Draft gap answers for review when an entry is selected.
  - Add api/app/agents/drafting.py draft(fact, term, choose) and routes/documents.py POST draft, prompts/registry.py and tests/test_drafting.py. Return only evidence-backed candidate lines or incomplete templates. Update web/components/CareerChat.tsx, app/dashboard/chat.css, lib/schema.ts, e2e/chat.spec.ts and README. Test unsupported terms, aliases, no autosave, consent, stale responses and confirmation.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest. From web/ run npm run lint, npm run typecheck and npm run test. For UI run npm run build and npm run test:e2e -- --workers=1. For contracts run uv run python -m app.contract in api/ and npm run contract in web/.

- [x] 26r. Confirm skills conversationally and improve job definitions.
  - Update api/app/routes/documents.py confirm_skill(doc, data, user, db), repositories/documents.py, services/glossary.py and tests/test_{documents,glossary}.py. Use a versioned manual Skills fact and local definitions when search is unavailable or irrelevant. Update web/components/{CareerChat,ResumeEditor,GapHelp}.tsx, lib/schema.ts, app/dashboard/chat.css, e2e/chat.spec.ts and README. Test no prior skills, skip, replay, examples, irrelevant sources, exports and version restoration. Also run uv run pytest --live-neon tests/test_documents.py from api/.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest. From web/ run npm run lint, npm run typecheck and npm run test. For UI run npm run build and npm run test:e2e -- --workers=1. For contracts run uv run python -m app.contract in api/ and npm run contract in web/.

- [x] 26s. Redesign the shared visual system and dashboard conversation.
  - Update web/app/globals.css, layout.tsx, dashboard/{page.tsx,chat.css}, components/CareerChat.tsx and e2e/chat.spec.ts. Render a chat transcript of accepted and skipped terms, scroll to the active turn with reduced motion, keep navigation responsive and separate the score from replies. Test narrow widths, reset, keyboard and no-answer paths.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest. From web/ run npm run lint, npm run typecheck and npm run test. For UI run npm run build and npm run test:e2e -- --workers=1. For contracts run uv run python -m app.contract in api/ and npm run contract in web/.

- [x] 26t. Classify confirmed skills into existing or new categories.
  - Implement api/app/services/skills.py add_skill(facts, doc, term) and normalize_skills(body, doc), integrate routes/documents.py and repositories/documents.py, update agents/alignment.py, tests/test_documents.py and README. Keep approved snapshots intact, handle old uncategorized additions, duplicates, full rows and avoid scoring headings or ambiguous Pi. Verify category placement, replay, PDF and restore via uv run pytest --live-neon tests/test_documents.py from api/.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest. From web/ run npm run lint, npm run typecheck and npm run test. For UI run npm run build and npm run test:e2e -- --workers=1. For contracts run uv run python -m app.contract in api/ and npm run contract in web/.

- [x] 26u. Offer job-specific summary rewrites, adjustable supported years and preview.
  - Add api/app/services/summaries.py options(job, baseline, content) and routes/documents.py GET summary for role-aligned suggestions, tests/test_summaries.py. Add web/components/SummaryStudio.tsx, ResumeEditor.tsx, app/editor/editor.css, lib/schema.ts, e2e/chat.spec.ts and README. Test years overlap, future dates, partial years, no evidence, JD exaggeration, explicit approval, saved preview and mobile. Use existing versioned edit flow.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest. From web/ run npm run lint, npm run typecheck and npm run test. For UI run npm run build and npm run test:e2e -- --workers=1. For contracts run uv run python -m app.contract in api/ and npm run contract in web/.

- [x] 26v. Recover dated role headers without pipes and join PDF continuations.
  - Update api/app/agents/extraction.py split_roles(lines), role_fact(header, block, count) and repair_imports(content) plus routes/profile.py and tests/test_extraction.py. Parse mixed separators and split dates, preserve explicit bullet boundaries, avoid interpreting prose as headers. Repair only untouched resume placeholders in review, preserve IDs, evidence, edits and stored revisions. Verify both synthetic layouts and the previously supplied PDF locally via uv run python - in api/.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest. From web/ run npm run lint, npm run typecheck and npm run test. For UI run npm run build and npm run test:e2e -- --workers=1. For contracts run uv run python -m app.contract in api/ and npm run contract in web/.

- [x] 26w. Simplify the dashboard keyword coverage card.
  - Update web/components/CareerChat.tsx Coverage(report), app/dashboard/chat.css and e2e/chat.spec.ts. Use one percentage, per-term segments and a native details disclosure. Verify unchanged, improved, unscored and mobile states with synthetic scores.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest. From web/ run npm run lint, npm run typecheck and npm run test. For UI run npm run build and npm run test:e2e -- --workers=1. For contracts run uv run python -m app.contract in api/ and npm run contract in web/.

- [x] 26x. Build a single-screen landing hero with a static header.
  - Update web/components/Landing.tsx Landing() and Threads(), web/app/{page.tsx,hero.css,globals.css,theme.css}, web/e2e/home.spec.ts and docs/desktop.png. Keep guide, guest choices and before/after sample in accessible dialogs. Verify no page overflow at desktop and phone sizes, short screens, reduced motion, keyboard, backdrop and sample toggling.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest. From web/ run npm run lint, npm run typecheck and npm run test. For UI run npm run build and npm run test:e2e -- --workers=1. For contracts run uv run python -m app.contract in api/ and npm run contract in web/.

- [x] 26y. Use dedicated dashboard pages and keep old bookmarks working.
  - Fix Windows static navigation payload paths in web/package.json and web/normalize-export.mjs. Copy nested __PAGE__.txt to dotted siblings within each route only when missing. Check for failed browser payload requests in the route test.
  - Create web/app/dashboard/Workspace.tsx Workspace({mode}) and {chat,resume,edit,applications}/page.tsx. Replace dashboard/page.tsx with a legacy fragment resolver. Update links in components/{CareerChat,ProfileEditor}.tsx and app/{account,interview,jobs,editor,import}/page.tsx, e2e/{chat,import,profile}.spec.ts and README. Verify direct refresh, back navigation, unknown fragments, legacy routes and new chat reset without duplicating profile fetches.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest. From web/ run npm run lint, npm run typecheck and npm run test. For UI run npm run build and npm run test:e2e -- --workers=1. For contracts run uv run python -m app.contract in api/ and npm run contract in web/.

- [x] 26z. Preserve resume links and wrapped content through import, editing and export.
  - Update api/app/{schemas/profile,agents/extraction,agents/quality,services/ingest,services/exports,repositories/documents}.py and tests/test_{extraction,exports,ingest}.py. Add optional Contact.github/linkedin/website and Fact.url fields, extract local web links only, keep structured education notes together. Update web/lib/schema.ts, components/{ResumeEditor,ProfileEditor,CareerChat,MatchReport}.tsx, app/{import,interview}/page.tsx and e2e/chat.spec.ts. Test URL isolation, pasted job headings, wrapped lines and PDF/DOCX text.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest. From web/ run npm run lint, npm run typecheck and npm run test. For UI run npm run build and npm run test:e2e -- --workers=1. For contracts run uv run python -m app.contract in api/ and npm run contract in web/.

- [x] 26aa. Give the tailored editor a section list, skill fields and explicit save controls.
  - Update web/components/{ResumeEditor,SummaryStudio,MotionChoice}.tsx, hooks/useDraft.ts, app/editor/editor.css, e2e/editor.spec.ts, README.md and api/app/services/exports.py with tests/test_exports.py. MotionChoice({label,value,options,onChange,disabled}) renders keyboard choices, skillFields(fact) returns category and details, saveNow() flushes pending edits. Test Escape, focus, order, conflicts, persistence across reload and skill export.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest. From web/ run npm run lint, npm run typecheck and npm run test. For UI run npm run build and npm run test:e2e -- --workers=1. For contracts run uv run python -m app.contract in api/ and npm run contract in web/.

- [x] 26ab. Replace generic loading bars with contextual progress.
  - Update web/components/{Feedback,Feedback.test,CareerChat}.tsx, app/{account,jobs,editor}/page.tsx, app/globals.css and e2e/jobs.spec.ts. Feedback({busy,error,label}) shows a compact, accessible motion status for each pending operation or an alert. Check no idle flash, reduced motion, slow saved jobs and error cleanup.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest. From web/ run npm run lint, npm run typecheck and npm run test. For UI run npm run build and npm run test:e2e -- --workers=1. For contracts run uv run python -m app.contract in api/ and npm run contract in web/.

## Technical decisions

### Meritloom redesign sequence before step 29

- [x] 28a. Improve document typography and reading order. Update api/app/services/exports.py, tests/test_exports.py, web/components/ResumeEditor.tsx and app/editor/editor.css. blocks(body) returns semantic rows, make_pdf and make_docx share type rules. Test long titles, wrapped contacts, Unicode, section breaks and selectable A4 text. Render a synthetic sample. In api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest. In web/ run npm run lint, npm run typecheck, npm test, npm run build and npm run test:e2e -- --workers=1.
- [x] 28b. Visual templates. Verify previews and exports for each design.
  - Move fictional sample PNGs to web/public and update README. Extend MotionChoice({options}) with optional preview path and caption in web/components/{MotionChoice,ResumeEditor}.tsx, style in web/app/editor/editor.css and check both images, keyboard dismissal and selection in web/e2e/editor.spec.ts. Preserve history controls and fit narrow screens.
  - In api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest -q. In web/ run npm run lint, npm run typecheck, npm test, npm run build and npm run test:e2e -- --workers=1 --config=playwright.local.config.ts using the temporary alternate port.
- [x] 28c. Interactive editor. Verify section navigation, zoom and mobile use.
  - Update web/components/ResumeEditor.tsx, web/app/editor/editor.css, web/e2e/editor.spec.ts and README.md. choose(key: Section | "contact" | null) synchronizes the panel and preview. Local numeric zoom from 75 to 150 percent stays outside saved content. Keep the compact chat and original read-only. Test direct jumps, keyboard reset, narrow viewport overflow and existing undo/save behavior.
  - In api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest -q. In web/ run npm run lint, npm run typecheck, npm test, npm run build and npm run test:e2e -- --workers=1 --config=playwright.local.config.ts with temporary port 4198 while 4100 is occupied.
- [x] 28d. Evidence-based wording. Verify suggested claims against approved facts.
  - Improve direct(text: str) and bullets(f: Fact, terms: list[str], diverse: bool) in api/app/agents/alignment.py. Test approved action phrases, negation, duplicate bullets, measurable outcomes and job relevance in api/tests/test_alignment.py. Preserve source facts and stable order on ties.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest -q. From web/ run npm run lint, npm run typecheck and npm test.
- [x] 28e. Upload and generation. Verify progress and recovery.
  - Show request-driven progress and recovery via ResumeProgress({label, hint}: strings) in web/components/ResumeProgress.tsx, CareerChat.tsx, web/app/import/page.tsx and web/app/globals.css. Check retained text, delayed extraction, reduced motion and idempotent retries in web/e2e/{import,chat}.spec.ts.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest -q. From web/ run npm run lint, npm run typecheck and npm test. Also run npm run build and npm run test:e2e -- --workers=1 --config=playwright.local.config.ts using temporary port 4198.
- [x] 28f. Contextual chat. Verify accepted edits and isolation.
  - Add postingExcerpt(message: string, term: string) and a local selected gap in web/components/CareerChat.tsx. Style contextual prompts in web/app/dashboard/chat.css. Test topic switching, quote boundaries, draft retention and confirmation in web/e2e/chat.spec.ts. Never promote posting text to claims.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest -q. From web/ run npm run lint, npm run typecheck and npm test. Also run npm run build and npm run test:e2e -- --workers=1 --config=playwright.local.config.ts using temporary port 4198.
- [x] 28g. Portfolio intake. Verify untrusted source handling and approval.
  - Accept optional GitHub, LinkedIn and portfolio links and a project with user-entered notes in web/app/import/{page.tsx,import.css}. validateLinks() returns an error or empty string. Merge typed links into the review draft only. Check invalid protocols, no fetch, approval and mobile in web/e2e/import.spec.ts. Document in README.md.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest -q. From web/ run npm run lint, npm run typecheck and npm test. Also run npm run build and npm run test:e2e -- --workers=1 --config=playwright.local.config.ts using temporary port 4198.
- [x] 28h. Landing page. Verify responsive sample interaction.
  - Rebuild the single hero around an interactive document preview in web/components/Landing.tsx and web/app/hero.css. Landing() keeps local classic or modern state and opens a larger sample dialog. Check switching, keyboard dismissal, touch and six screen sizes in web/e2e/home.spec.ts. Inspect captured renders.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest -q. From web/ run npm run lint, npm run typecheck and npm test. Also run npm run build and npm run test:e2e -- --workers=1 --config=playwright.local.config.ts using temporary port 4198.
- [x] 28i. Export polish. Verify page breaks and independent extraction.
  - Update api/app/services/exports.py and api/tests/test_exports.py. link_parts(kind: str, value: str, urls: set[str]) yields text and optional web target for explicit fields only. Verify PDF annotations and DOCX relationships, escaped query strings, page flow and extracted text for both templates. Keep unrelated text inert. Document in README.md.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest -q. From web/ run npm run lint, npm run typecheck and npm test.
- [x] 28j. Verify the release locally. Deployment and all external operations deferred by owner.
  - Adjust api/app/services/exports.py SPACE for contact lines if the independent PDF reader joins a name to a URL. Verify the first two lines remain distinct in the release runner.
  - Check api/app/services/ingest.py and api/tests/test_ingest.py for repeated scheme-less URLs on reimport. visible_link(url: str, text: str) checks exact targets. Set $env:MERITLOOM_TEST_PORT='4198' before npm run test:e2e -- --workers=1.
  - Local release only per owner. Add api/evaluation/local_release.py run() -> None with synthetic route and template cases, require static pages, assets, private admin exclusion and two-format text round trips. Update web/playwright.config.ts, docs/production.md and README.md. Run uv run python -m evaluation.runner and uv run python -m evaluation.local_release from api/ after the web build. No external actions.
  - From api/ run uv run ruff check ., uv run ruff format --check . and uv run pytest -q. From web/ run npm run lint, npm run typecheck and npm test. Also run npm run build and npm run test:e2e -- --workers=1 on port 4198.

- Rank relevant outcomes and ground optional summaries in the best matching role. Use exact approved lines and bounded wording rules.
- Show import and matching progress and retry the same generation safely. Avoid invented progress percentages.
- Let applicants choose a gap and see it in the original posting. Keep excerpts local and out of approved evidence.
- Preview portfolio links and a manual project before approving an import. Never fetch supplied links.
- Show interactive resume samples in a responsive single hero. Keep small screens focused with a template dialog.
- Embed verified web links in PDF and Word and improve page breaks. Regenerated both web/public/sample PNG previews from the one-page fictional exports.
- Verify the local release and preserve contact lines on document reimport. Local only by owner request. Verified four round trips and static routes. 85 backend tests passed, 21 skipped, 3 frontend unit tests and 24 browser checks passed. Fixture self-check only. No live provider or Neon verification.
- Keep zoom and section selection local to the full editor so they never create document versions or change exports.

- Use static fictional PDF thumbnails for template comparison without uploading user data.

- Share semantic rows across PDF and Word with browser typography approximating the printed document. Keep the heading chain with the first bullet where possible.

- Use a public beta on the free Render plan with separate production Neon storage. Keep automatic deploys off and enable Groq and Tavily only. Gemini remains evaluation-only because of audience and territory restrictions.

- Deploy a pinned staging commit on the free Render service with a separate free Neon project. Keep the runtime free of migration credentials and AI provider keys. Verify recovery against a disposable point-in-time branch.

- Delay short progress animations and honor reduced motion while keeping status announcements available.

- Split legacy category text when editing a skill. Keep the existing serialized save path for immediate and automatic saves.

- Keep optional links local and display them as plain text. Do not fetch embedded links or count them against contact completeness.

- Use static dashboard pages with a legacy fragment redirect and normalize Windows segment filenames inside each exported route.

- Use a static header and one viewport-height hero with decorative SVG threads. Retain normal overflow for zoom and move the example to a dialog.

- Use one segment per job term and retain the expandable alignment explanation.

- Use validated month names and date ranges to identify job headers. Reinterpret only intact fallback imports on read, preserving manual edits and stored snapshots.

- Build editable summaries deterministically from matched skills and recorded roles. Use full non-overlapping months or the approved headline to cap overall years and require explicit application.

- Group only user-confirmed additions on the tailored copy. Ignore category labels in coverage and suppress ambiguous standalone Pi.

- Keep chat turns in session state, respecting reduced motion. Use compact workspace navigation on mobile.

- Keep the isolated Neon integration endpoint unpooled for transaction-scoped schema tests.

- 26r uses explicit confirmation for each new skill and stores it only in the document version. An optional work example can accompany a skill. Keep industry claims separate. Common definitions have local wording and optional Tavily links.

- Offer bounded drafts with optional AI candidate selection and require completion of unsupported terms. Replace the source line only on confirmation.

- Only recognized terms reach Tavily. Local definitions work without credentials and external content stays outside resume claims.

- Save confirmed lines in versioned copies only. Recompute all terms after each answer and keep skipped gaps visible.

- Keep all counted terms inspectable and never accept a lower coverage trial. A flat score can still reflect reordered evidence.

- Parse packed education on read only when separate fields are empty. Keep the original excerpt.

- Use versioned job and ranking prompts with deterministic selection, editing, iteration and scoring. Require opt-in to derive a missing summary and keep its original view separate in ResumeEditor.

- Group chips visually while retaining their source records. Pin only real summaries above editable sections. Check loading and preview semantics in profile and editor browser tests.

- Create a job and validated proposal together. Preserve original evidence and rank whole lines by approved technology matches. Applications shows saved job targets. AI processing is opt-in.

- Use local import by default. Save and approve the preview via version-bound requests. Keep manual and interview entries.

- Store source-backed technology stacks separately for matching and export. Manual entries initialize the new field in ProfileEditor.tsx.

- Parse dated work blocks locally before classification. Keep original excerpts and require explicit draft replacement for unmatched imported jobs.

- Use explicit Present for current employment. Skills retain their source and title as a group. Self-host Manrope.

- Keep profile progress on the action itself. Respect reduced motion and share the same review layout across entry paths.

- Preserve exact source lines. Budget extraction output by line count and keep completed batches in tab memory only to limit repeat model calls.

- Use disclosed automatic routing for AI actions, keep local heading extraction available and validate line references within each batch.

- Proxy /api to port 8000 only in Next development. Keep production on the static same-origin build.

- Count one export per guest session across both formats. Preserve guest work on registration. Existing-account login grants temporary export access without importing a profile. Use email only as an identifier. No mail provider or password reset.

- Keep staging on a manual deployment branch and restrict registration by operator email and secret invite.

- Check the current engine for readiness and clear owner throttle keys while retaining the shared IP budget.

- Keep provider probes synthetic and bounded. Require independent human review before production.

- Require verified database roles on every admin request. Keep recent API timings in process and publish synthetic evaluations with releases.

- Verify export text before serving. Unsupported PDF glyphs require DOCX. ReportLab ships through the production lockfile without Dockerfile changes.

- Keep editor undo history in memory and serialize debounced version writes. Conflict resolution is explicit.

- Immutable snapshots and version-checked saves preserve edits. Job deletion cascades to documents.

- Comparisons use approved snapshots and temporary proposals. Reopening a job uses local analysis. Step 21 adds document history.

- Keep proposed text separate and validate each change against an approved fact and deterministic transformation.

- Report separate quality.v1 ratios and transparent binary concept cosine. AI feedback requires a source quote.

- Match only approved facts. Follow-up replies stay unsaved until reviewed.

- Save authenticated job snapshots with exact source excerpts. Keep external AI analysis opt-in.

- Save bounded interview turns with cursor checks and stable evidence IDs before profile review.

- Use line IDs and original excerpts, then pause at editable review before any write.

- Use pypdf and python-docx with a time-bounded subprocess and transient input.

- Limit provider attempts per UTC day in Neon and send only minimized inputs with explicit consent.

- Gold self-checks measure fixture consistency only. Require exact evidence triples for regression tests.

- Manual editing is available from Account. Resend live delivery still needs configuration. AI import and interviews are scheduled for later steps.

- Keep approved JSONB snapshots immutable with a database trigger and lock draft writes by owner, profile ID and version.

- Use URL fragments for one-use mail tokens. Provider tests are simulated. Live delivery needs a verified sender and key.

- Use seven-day revocable Secure cookies, strict origin plus custom header, Argon2id and shared PostgreSQL throttling.

- Use a fictional sample and label pending workflows until integration.

- Pin Ubuntu 24.04 for Chromium. Keep host environments outside the non-root image.

- Use Node 24 and static trailing-slash exports. ESLint 9 is deprecated but matches Next plugin peer ranges. Track upgrade compatibility.

- Editorial typography and single-view mobile editing preserve document readability.

- Direct migrations and isolated transactional test schemas keep development records separate.

- Use an app factory and separate liveness from readiness. Starlette TestClient uses httpx2 alongside httpx.

- Use Meritloom and main. Git trust scoped to this workspace per invocation.

- Prefer one API and database over independently deployed agents. Keep workflows testable with fake providers and deterministic fixtures.
- Start with one active profile per account and allow multiple revisions. Keep raw upload retention transient. Store only reviewable evidence needed for traceability.
- Compare the actual baseline and proposed document using the same job snapshot. Label a profile-derived baseline when no original exists. Show matched counts and denominators, separate semantic signals and qualitative feedback. No invented aggregate score.
- Free tiers target development and low-volume demos. Check current limits, provider privacy terms, parser licensing and production hosting costs before adoption. No automatic paid fallback.

## Log

- 2026-12-18 — Inspected workspace including hidden entries. Git reported no repository. Drafted roadmap for approval. No application, tests or linters exist yet.
- 2026-12-18 — Step 0. Verified root, staged files, whitespace and secret exclusions. Neither linter exists yet.
- 2026-12-18 — Step 1. Locked sync, Ruff lint and format, and three tests passed. Frontend not scaffolded.
- 2026-12-18 — Step 2 pending. Seven local tests and both Ruff checks passed. Live check failed because MERITLOOM_TEST_DATABASE_URL is missing. See README for setup.
- 2026-12-18 — Step 2. Development migration, five live database suite checks, seven local tests and Ruff passed. No web yet.
- 2026-12-18 — Step 3. Verified 320 and 1200px layout sums, keyboard paths and text contrast of at least 5.45 on canvas. Ruff and seven local tests passed. Web pending.
- 2026-12-18 — Step 4. Clean npm ci, lint, strict types, Vitest, static export, Playwright, Ruff and seven API tests passed.
- 2026-12-18 — Step 5. Clean CI 50210560230 passed API, web, schema comparison and Docker checks. Local checks passed.
- 2026-12-18 — Step 6. Eight API, two component and two Playwright tests passed with lint, types, export and screenshot review.
- 2026-12-18 — Step 7. All 11 tests with live Neon, Ruff, ESLint, typecheck and two Vitest tests passed. Development is at 0002.
- 2026-12-18 — Step 8. 13 live-inclusive API tests, both linters, types, two Vitest and three Playwright tests passed. Development migrated to 0003.
- 2026-12-18 — Step 9. 15 API tests with live Neon, both linters, typecheck and two Vitest tests passed. Development migrated to 0004.
- 2026-12-18 — Step 10. 15 API checks with live Neon, Ruff, ESLint, typecheck, two Vitest and five Playwright tests passed. Edge registered, saved, approved and reloaded through FastAPI on a temporary Neon schema.
 - 2026-12-18 — Step 11. Seven cases with 11 labels checked. Bad predictions failed as expected. Ruff, ESLint, types, 15 API tests and two Vitest tests passed. Four opt-in Neon tests skipped for this offline change.
- 2026-12-18 — Step 12. 24 live-inclusive API tests, Ruff, ESLint, typecheck, Vitest and both synthetic provider checks passed. Migration 0005 applied.
- 2026-12-18 — Step 13. 21 offline API tests and two web tests passed with lint, formatting and type checks.
- 2026-12-18 — Step 14. 22 API tests, two Vitest and six browser tests passed with lint, types and export. Both providers matched 2 of 2 synthetic labels.
- 2026-12-18 — Step 15. 29 tests with live Neon, lint, types, two Vitest, build and seven browser checks passed. Migrated to 0006.
- 2026-12-18 — Step 16. 24 offline tests, seven job and database checks with Neon, both linters, formatting, types and Vitest passed. Development migrated to 0007.
- 2026-12-18 — Step 17. 25 offline tests, live approved-only and stale revision checks, Ruff, ESLint, typecheck and two Vitest tests passed.
- 2026-12-18 — Step 18. 27 offline API tests and two Vitest checks passed with Ruff, formatting, schema generation, ESLint and types. Eight Neon checks opt-in.
- 2026-12-18 — Step 19. 33 offline API tests, seven tailoring tests including live Neon, Ruff, formatting, types, ESLint and Vitest passed.
- 2026-12-18 — Step 20. 42 API tests with live Neon, two Vitest and ten browser tests passed with lint, formatting, types and export. A synthetic Edge session verified approval, comparison, reload and follow-up review against Neon.
- 2026-12-18 — Step 21. 33 offline API tests, six live database and document tests, both linters, types, formatting and Vitest passed. Migration 0008 applied.
- 2026-12-18 — Step 22. Ruff, formatting, 33 offline API tests, lint, types, Vitest, export and eleven browser tests passed.
- 2026-12-18 — Step 23. 37 offline API tests, five live-inclusive export checks, both linters, types, build, Vitest and eleven browser tests passed. Inspected PDF and Word renderings of both templates.
- 2026-12-18 — Step 24. 37 offline and six Neon checks passed. Migration 0009 applied. Ruff, web lint, types, Vitest, export and 12 browser tests passed.
- 2026-12-18 — Step 25. Both providers passed the fixed extraction and job probe with three correct local links each. Ruff, 38 offline tests, ESLint, types and Vitest passed. Human review pending.
- 2026-12-18 — Step 26. Ruff, 38 offline and four live-inclusive checks, lint, types, Vitest, clean build, 12 browser tests and both audits passed. Private CI 50267546187 verified Docker.
- 2026-12-18 — Step 27 pending. Staging registration checks passed with live Neon, 38 offline tests, both linters, types, Vitest, build and 12 browser tests. Live service, mail and restore checks pending.
- 2026-12-18 — Step 26a. Migration 0010 applied. Ruff, 59 live-inclusive API tests, ESLint, typecheck, two Vitest tests, build and 12 browser tests passed. Edge confirmed the guest interview and a PDF followed by a blocked Word export and signup. Mail checks removed by request.
- 2026-12-18 — Step 26b. Ruff, 44 offline tests, ESLint, types, Vitest, build and 13 browser checks passed. Edge verified guest replies, skip and reload on localhost:3000. Reviewed desktop and mobile screenshots.
- 2026-12-18 — Step 26c. Ruff, 46 offline tests, two live Neon journeys, lint, types, Vitest, build and 14 browser checks passed. Verified a guest import and a 7,024-byte synthetic AI probe with 31 grounded entries. Reviewed both layouts.
- 2026-12-18 — Step 26d. Both linters, formatting, contract, typecheck and build passed. API 48 passed and 17 skipped offline, two live journeys passed. Two web unit and 15 browser tests passed including interrupted retry. A synthetic three-batch import reached review with live AI.
- 2026-12-18 — Step 26e. Reviewed synthetic dashboard screenshot. Both linters, Ruff formatting, typecheck and build passed. API 48 passed, 17 skipped. Two web unit and 16 browser tests passed including mobile save feedback.
- 2026-12-18 — Step 26f. Reviewed synthetic skill chips. Contract, linters, formatting, typecheck and build passed. API 49 passed and 17 skipped, two web unit tests passed. After a browser launch conflict all 16 passed with npm run test:e2e -- --workers=1.
- 2026-12-18 — Step 26g. Checked supplied PDF locally and synthetic guest import. Ruff and formatting passed, 51 API tests passed and 17 skipped. Web lint, typecheck, build, two unit and 17 browser tests passed.
- 2026-12-18 — Step 26h. 52 API tests passed, 17 skipped. Both linters, format, contract, types and two unit tests passed. Verified supplied CV locally.
- 2026-12-18 — Step 26i. 52 API passed, 17 skipped. Both linters, format, types, production build, two unit and 15 browser tests passed.
- 2026-12-18 — Step 26j. 54 API tests passed and 18 skipped offline, two live Neon document tests passed. Both linters, formatting, contract, types, build, two web unit and 16 browser tests passed. Verified synthetic guest generation, PDF download and second download gate.
- 2026-12-18 — Step 26k. 57 API passed, 18 skipped. Both linters, format, build, types, two unit and 17 browser tests passed.
- 2026-12-18 — Step 26l. 61 API passed, 18 skipped offline. Two live document tests, 17 browser tests, two unit tests, contract, types, build and both linters passed. Verified supplied PDF locally against a synthetic job in both export formats.
- 2026-12-18 — Step 26m. Ruff and 62 API tests passed with 18 integrations skipped. Web lint, types, two unit tests, export build and 17 browser tests passed.
- 2026-12-18 — Step 26n. 64 API tests passed, 18 integrations skipped. Ruff, web lint and types, production build, two unit and 17 browser tests passed.
- 2026-12-18 — Step 26o. Ruff, 65 offline tests with 19 integrations skipped, three live Neon document tests including PDF evidence, lint, types, two unit tests, build and 18 browser tests passed.
- 2026-12-18 — Step 26p. Ruff, 67 API tests with 19 skipped, lint, types, two unit tests, build and 18 browser tests passed. Tavily mocked because no key configured.
- 2026-12-18 — Step 26q. 69 offline tests passed with 19 skipped, plus uv run pytest --live-neon tests/test_documents.py in api/ passed all four tests. Ruff, lint, types, two unit tests and build passed. All 18 browser tests passed on rerun after a browser startup failure. Model selection tested with stubs.
- 2026-12-19 — Step 26r in progress. 71 offline tests passed, 21 skipped. Ruff, lint, types, unit tests, build and 19 browser cases passed after rerunning one browser launch failure. Live public GraphQL lookup returned a source. Live document tests blocked by rejected disposable database credentials. Keep step unchecked until verified.
- 2026-12-19 — Step 26r. Verified the refreshed direct test endpoint. All six document tests passed including five live Neon cases, skill confirmation, replay, restoration and PDF export. Earlier offline and web checks passed.
- 2026-12-19 — Step 26s. 71 offline tests, lint, types, unit tests, static build and 19 browser checks passed. Inspected 375 and 1280 pixel previews.
- 2026-12-19 — Step 26t. 72 offline checks and seven document tests with live Neon passed after transient database errors. Ruff, lint, types and unit tests passed.
- 2026-12-19 — Step 26u. 74 offline tests passed with 21 skipped. Ruff, lint, types, two unit tests, static build and 20 browser tests passed including mobile preview and saved summary approval.
- 2026-12-19 — Step 26v. 76 offline tests passed, 21 integrations skipped. Both linters, formatting, type checks and two web unit tests passed. Local PDF verification returned identical role fields with and without separators.
- 2026-12-20 — Step 26w. Verified desktop and mobile 79 percent previews. Ruff, 76 offline checks with 21 integrations skipped, lint, types, unit tests and build passed. 19 browser checks passed immediately and interview passed on retry after a navigation timeout.
- 2026-12-21 — Step 26x. 76 offline API tests passed, 21 skipped. Ruff, lint, types, unit tests, static build and 21 browser tests passed. Verified viewport fit across six sizes and refreshed README screenshots.
- 2026-12-21 — Step 26y. Ruff, format, API tests (76 passed, 21 skipped), lint, types, unit tests, build and all 22 browser tests passed. Verified history three consecutive times after fixing missing navigation payloads.
- 2026-12-21 — Step 26z. Ruff, formatting, pytest (79 passed, 21 skipped), contract, frontend lint, types, unit tests, build and 22 browser checks passed.
- 2026-12-21 — Step 26aa. Ruff and format, 80 pytest passes with 21 skips, web lint, types, Vitest, static build and 23 Playwright checks passed including save and reload.
- 2026-12-21 — Step 26ab. Ruff, formatting, pytest (80 passed, 21 skipped), frontend lint, types, three unit checks, build and 24 browser tests passed.
- 2026-12-21 — Step 27. Candidate 37b96c0 passed CI 50775405245, live Neon signup test, isolated migration, HTTPS journeys, restart, exports and restore comparison. Free plans verified. Delayed usage metrics recorded in docs/staging.md.
- 2026-12-26 — Step 28 documentation finalized for the December 21 release. Verified CI 50784483825, synthetic evaluation, production migration, live HTTPS, registration, downloads, isolation, erasure and alert settings.
- 2026-12-26 — Step 28a. Checked two fictional A4 PDF samples visually. Ruff, formatting, pytest (81 passed, 21 skipped), lint, types, 3 unit tests, build and 24 browser tests passed. Used an alternate local port because 4100 was occupied.
- 2026-12-26 — Step 28b. Verified both previews and keyboard selection. Ruff, formatting, pytest (81 passed, 21 skipped), lint, types, 3 unit tests, build and all 24 browser tests passed. Removed temporary port override.
- 2026-12-26 — Step 28c. Checked mobile zoom, keyboard fit and preview navigation. Ruff, formatting, pytest (81 passed, 21 skipped), lint, types, 3 unit tests, build and 24 browser tests passed on temporary port 4198.
- 2026-12-26 — 28d. Rank relevant outcomes and ground optional summaries in the best matching role. Both linters, formatting, pytest, typecheck and unit tests passed.
- 2026-12-26 — 28e. Show import and matching progress and retry the same generation safely. Both linters, formatting, pytest, typecheck and unit tests passed. Production build and browser suite passed.
- 2026-12-26 — 28f. Let applicants choose a gap and see it in the original posting. Both linters, formatting, pytest, typecheck and unit tests passed. Production build and browser suite passed.
- 2026-12-26 — 28g. Preview portfolio links and a manual project before approving an import. Both linters, formatting, pytest, typecheck and unit tests passed. Production build and browser suite passed.
- 2026-12-26 — 28h. Show interactive resume samples in a responsive single hero. Both linters, formatting, pytest, typecheck and unit tests passed. Production build and browser suite passed.
- 2026-12-26 — 28i. Embed verified web links in PDF and Word and improve page breaks. Both linters, formatting, pytest, typecheck and unit tests passed.
- 2026-12-26 — 28j. Verify the local release and preserve contact lines on document reimport. Both linters, formatting, pytest, typecheck and unit tests passed. Production build and browser suite passed.
