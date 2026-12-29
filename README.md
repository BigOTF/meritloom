# Meritloom

**[Open Meritloom](https://meritloom-umber.vercel.app/)** | [Import a resume](https://meritloom-umber.vercel.app/import/) | [Architecture](#architecture) | [CI runs](https://github.com/BigOTF/meritloom/actions/workflows/ci.yml)

Meritloom helps you tailor a résumé to each job using experience you’ve verified. Build a career profile once, review suggested edits against the original facts and save a separate draft for each application.

## Try the workflow

1. Paste a fictional résumé or start from scratch. Review the extracted roles, projects and skills.
2. Confirm the experience you want to include and add a job description.
3. Compare the suggested changes with your original experience, edit the draft and export a PDF or Word document.

## How the suggestions work

The [tailoring workflow](api/app/agents/tailoring.py) links suggested edits to approved facts and checks the supporting evidence. You can change a draft without overwriting the profile used for other applications.

Vercel serves the [Next.js frontend](https://github.com/BigOTF/meritloom/tree/vercel-web/web). The FastAPI service runs on Render and stores career records in Neon PostgreSQL. The first API request can take longer after inactivity.

## Editor and templates

See the [production notes](docs/production.md) for release details.

PDF and Word exports preserve the visible text of professional and project links. Web links without a scheme use HTTPS. Exporting never requests those pages.

Open **Add links or a project** before uploading or pasting a resume to include a portfolio, GitHub, LinkedIn or a project missing from the file. Typed links take priority in the preview. Meritloom does not fetch these pages. Review the draft before saving.

In the full editor, choose a section to bring it into view or use its pencil in the live preview to open the matching fields. On phones, switch between Edit and Preview. Zoom from 75% to 150% and use the percentage button to fit the page again. Zoom affects only the preview.

Compare [Classic](web/public/sample-classic.png) and [Modern](web/public/sample-modern.png) using the same fictional candidate. The template picker shows these exported A4 samples. The editor approximates the layout, and Word may paginate differently depending on available fonts.

![Meritloom landing page](docs/desktop.png)

[Mobile preview](docs/phone.png) · [How it works dialog](docs/guide.png)

### Local release check

In `web/`, run `npm run build` and `npm run test:e2e -- --workers=1`. If another service uses port 4100, set `$env:MERITLOOM_TEST_PORT='4198'` in PowerShell before the browser tests. In `api/`, run `uv run python -m evaluation.local_release` after building. It checks the static pages served through FastAPI and reimports synthetic PDF and Word files for both templates. It needs no live credentials.

## Architecture

See the [design system](DESIGN.md) for the visual identity, responsive editor layouts and accessibility requirements.

The Next.js workspace talks to a FastAPI service backed by Neon PostgreSQL. AI workflows propose evidence-linked edits for review. The approved profile remains separate from each application.

## Development

Start with Git, uv and Python 3.12. See [the engineering guide](AGENTS.md) for the implementation sequence and verification rules. Keep credentials in ignored local environment files and use synthetic data for tests.

[Open Meritloom](https://meritloom-umber.vercel.app/) · [Import a resume](https://meritloom-umber.vercel.app/import/) · [Sign in](https://meritloom-umber.vercel.app/account/)

The public beta includes one download per guest session. Create an account in the same session to keep your work. Optional AI features use Groq and glossary lookup uses Tavily. The free host can take time to wake up. Use fictional data only on the separate [staging demo](https://meritloom-staging.onrender.com/).

## API

From `api/` run the following commands.

```powershell
uv sync --locked
uv run alembic upgrade head
uv run uvicorn app.main:create_app --factory --reload --no-access-log
```

Check [liveness](http://127.0.0.1:8000/api/health) or browse [local API docs](http://127.0.0.1:8000/api/docs). Configuration defaults to development. Set MERITLOOM_ENVIRONMENT=production to disable the schema and interactive docs.

Run verification from `api/` with `uv run ruff check .`, `uv run ruff format --check .` and `uv run pytest`.

## Neon database

In the [Neon console](https://console.neon.tech/), create a free project and a separate disposable test branch. Use **Connect** to copy PostgreSQL URLs with TLS. From `api/`, copy `.env.example` to `.env` once and uncomment the relevant lines. Keep passwords local.

- MERITLOOM_DATABASE_URL uses the development branch with connection pooling enabled.
- MERITLOOM_MIGRATION_URL uses the same development branch with pooling disabled.
- MERITLOOM_TEST_DATABASE_URL uses the disposable branch with pooling disabled. Never use a production database for tests.

From `api/`, run `uv run alembic upgrade head` to establish the revision marker. The initial revision creates no domain tables. The API returns 503 from `/api/ready` when the database is missing or unavailable.

Run `uv run pytest --live-neon tests/test_database.py` to verify migration reversal and session rollback in a temporary schema. The regular suite skips this check.

## Web

From `web/` use Node 24 and npm. Run `npm ci` followed by `npm run dev` for local development. The production build produces static assets in `out/`.

Run `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build` and `npm run test:e2e` in order. Playwright uses installed Edge on Windows. On Linux install Chromium with `npx playwright install --with-deps chromium`.

## Integration and CI

From `api/` run `uv run python -m app.contract`, then from `web/` run `npm run contract`. Commit the generated TypeScript schema with API changes. CI checks schema drift and serves the static export and API from one origin. To run them together locally, build the web app before starting the API.

From the root run `docker build -t meritloom .` and `docker run --rm -p 8000:8000 meritloom` for a smoke test without credentials. Use runtime secrets for database access. The image excludes environment files and runs under a non-root UID.

## Sessions

Use http://localhost:8000 for local same-origin testing after building the frontend. Configure MERITLOOM_ORIGIN to match the exact browser origin without a trailing slash. Use HTTPS outside localhost. Browser writes require the X-Meritloom header set by the typed client. New passwords require at least eight characters, uppercase and lowercase letters, a number and a symbol. The server caps input at 128 characters. Run `uv run pytest --live-neon` in `api/` to include the account and migration tests on the disposable branch.

## Guest access and accounts

Build first with `npm run build` in web/, then run the API as above. Open http://localhost:8000 to use the full app. Rebuild after UI changes.

For live UI edits, keep FastAPI running on port 8000 and run `npm run dev` from web/ in a second terminal. Open [the interview](http://localhost:3000/interview/) using localhost. The development server proxies /api to Python. Use the default development origin http://localhost:8000. Production keeps the static export and a single configured origin.

The interview saves submitted answers. Enter sends, Shift + Enter adds a line and Skip advances without adding a fact. Review answers opens the editable profile before approval.

Start with a resume or interview. The first successful guest export uses the allowance for that session across both formats. A fresh browser session can start a new trial. Guest records live in Neon. Sessions expire after seven days and new guest creation clears expired workspaces in batches. Create an account in the same session to keep the workspace. Signing in to an existing account grants temporary access to download the guest document during that session without copying guest facts into the saved profile.

Use your email as a login identifier and a unique Meritloom password. Email ownership is unverified. There is no mail service or password reset. Keep the password in a password manager. Strength labels estimate complexity locally.

## Dashboard

![Career profile review](docs/dashboard.png)

After building the web app, start the API and open [Meritloom](http://localhost:8000/). Start an interview, upload a resume or sign in to open a saved profile. Add a skill or role, save the draft, then review and approve it. You can also import a resume or start a resumable interview.

## Career records

A signed-in user can maintain one profile. Each manual fact has a stable ID and source. A saved draft is separate from its approved revisions. The approval endpoint copies the current version, and a database trigger prevents editing those snapshots. The API accepts year-only dates and overlapping experience. Stale edits return 409 and deleting a profile also deletes its revisions.

## Offline evaluation

From `api/` run `uv run python -m evaluation.runner` for the fixture self-check. Seven synthetic cases with 11 labeled claims passed. This measures fixture consistency only. No model has been benchmarked.

To compare synthetic outputs, run `uv run python -m evaluation.runner predictions.json`. Supply a JSON object mapping every case ID in [the dataset](api/evaluation/cases.json) to a list of field, value and evidence objects. Use synthetic data only. Precision divides exact matches by unique predictions. Recall divides matches by gold claims. Undefined ratios appear as null. Any missing, duplicate or unexpected triple fails the run. Alternative wording needs human review.

## Model gateway setup

Create a free-tier key in [Groq Console](https://console.groq.com/keys) and [Google AI Studio](https://aistudio.google.com/apikey). Use projects without paid billing. Set MERITLOOM_GROQ_API_KEY and MERITLOOM_GEMINI_API_KEY in the ignored api/.env file. Keep secrets out of web builds, logs, screenshots and Git. Check [Groq limits](https://console.groq.com/docs/rate-limits) and [Gemini pricing and data use](https://ai.google.dev/gemini-api/docs/pricing) before using a provider with personal data.

From api/ run `uv run python -m app.services.gateway` for synthetic checks. The command sends only a fixed Python skill example with instructions and an output schema. It exits unsuccessfully if either key is missing or the response fails validation. Run `uv run pytest --live-neon` for the isolated database concurrency test.

The gateway accepts an ordered list of permitted providers. Each attempt consumes one of 20 requests per user per UTC day, including retries. Input is capped at 6,000 UTF-8 bytes including system instructions and schema. Extraction reserves 768 output tokens plus 40 per numbered line, capped at 1,536. Other tasks allow 1,024. A reported output cutoff triggers fallback to the next permitted provider. Network and malformed responses allow one retry per provider. PostgreSQL events record model, prompt version, status, duration and reported token total. Never pass full contact records. Pattern redaction alone cannot remove all personal details.

## Document ingestion

Authenticated clients can POST PDF, DOCX or UTF-8 text to /api/ingest/{kind} with the corresponding content type. Use pdf, docx or text for kind. Files are processed in memory with a 5 MiB upload limit, 12 PDF pages, 32,000 extracted characters and a 12-second parser deadline. DOCX has a decompressed size limit because pagination depends on layout. Scans require pasted text. The parser uses pypdf and python-docx and makes no AI calls.

## Review an import

![Guided tailoring conversation using a synthetic role](docs/tailoring-chat.png)

In the tailored editor, open a section to edit it. Changes autosave after a short pause. Choose **Save now** to send pending edits immediately. Wait for **Saved** and a version number before leaving. Open **My resumes** to continue editing or use version history to restore an earlier copy. These edits leave the approved profile unchanged.

Import reads supported web addresses from the contact header and project entries. Check the links during review. For older imports add missing links manually or review a new import before replacing saved entries.

The dashboard opens a guided tailoring chat. Send a target role and then a posting, or paste the full posting at once. Standard matching is local. Optional AI matching shares posting text and selected excerpts with the configured providers. Each successful request saves a job snapshot and a separate, downloadable proposal. Applications lists those saved targets and their resumes. The chat transcript is temporary. Use My resume for corrections or a fresh upload.

On /import/ drop a PDF or DOCX for a local preview, or paste text and select Preview resume. Saving approves the displayed content for tailoring. File import does not contact AI providers.

In a two-label synthetic smoke check, Groq and Gemini each returned both expected entries with no extra entries (2/2 precision and 2/2 recall). This small example is insufficient to estimate production accuracy.

## Career interview

For grouped work imports, use a Professional Experience heading and a separate line for each role such as “Designer, Sample Studio | May 2021 – Present”. Keep responsibilities below the heading. Each recognized role gets one description. Re-importing previews a fresh replacement of resume-sourced facts and their edits. Manual and interview entries remain. Review before saving.

In the profile editor, choose a month or just a year with the calendar, or type YYYY or YYYY-MM. Check “I currently work here” to replace the end date with “Present” in the profile and future exports. Unchecking it clears the end date. For skills, type a comma or press Enter to create a chip. Select the text to edit it or × to remove it. Each group of chips shares one 180-character title and its original evidence.

Use /interview/ to answer one question at a time. Submitted answers and skipped topics are stored per account. Leaving mid-answer discards unsent text. The interview uses local branching with an optional AI-generated achievement question based on the transferable skill answer. Review and correct entries in the profile editor. Existing entries with the same interview ID are preserved.

## Job analysis

Authenticated POST /api/jobs accepts description, optional title and company, and an optional provider. Local analysis uses headings and language cues. AI analysis sends only the description after filtering, after opt-in. Both modes retain exact excerpts for review. Unknown terms remain keywords. GET or DELETE /api/jobs/{job_id} is owner-scoped. Treat automatic labels as suggestions, especially when a sentence mixes requirements and preferences.

## Matching and follow-up

The matching endpoint reads the latest approved snapshot only. Matches link to fact IDs using explicit terms and a small alias dictionary. The matcher ignores goal entries and screens for negation and learning language. It can miss nuanced evidence. A missing link means the system found no supporting text. Follow-up answers produce unsaved suggestions, which require separate profile review and approval.

## Match report and quality.v1

Each signal shows hits divided by eligible items. A zero denominator means unavailable. Required, preferred, experience, responsibility and keyword coverage count terms with exact or alias evidence. Tenure needs human verification. Contact checks count name, email, phone and location. Structure checks count name, experience or education or projects, and skills.

For employment, project and achievement entries, use details or title. Report distinct normalized entries, entries of at most 35 words, and entries containing a percentage, multiplier or recognized count unit. Plain-text checks look for tabs and table separators. These heuristics cannot verify claims or guarantee ATS compatibility.

Concept similarity uses binary cosine over case-folded word sets after removing common words and normalizing a small dictionary of technology aliases and related verbs. Divide the shared count by the square root of the product of both set sizes. This approximates topic overlap and can miss context or negation. Optional AI feedback must quote approved text and never changes a score.

## ATS alignment

Generated resumes report literal keyword coverage out of 100. Each distinct recognized term counts once. A curated vocabulary and explicit named tools in requirement lists limit noise from recruiter notices. This can miss unfamiliar skills. Inspect the counted terms before relying on a score. A boundary-aware, case-insensitive match in a non-negated evidence clause earns one hit. Coverage is round(100 × hits / terms), unavailable without terms. Keyword groups are heuristic. Chat asks about outstanding terms before review. Confirm a truthful resume line for an existing entry or skip it. Each confirmation saves a document version and rescores all terms locally without changing the profile. Full keyword coverage cannot guarantee ATS acceptance. The initial pass selects source bullets, a second favors distinct supported terms, and a third expands known abbreviations. The original is retained if the first pass loses coverage. Later passes are discarded without gains. Review edits against the original. The report describes the generated snapshot before subsequent manual edits.

## Tailoring boundaries

POST /api/jobs/{job_id}/tailor requires the profile ID and approved revision shown by the match endpoint. The baseline is that approved profile snapshot. Local ranking prioritizes required matches, evidence counts and exact mentions of approved technologies. It can reorder complete responsibility lines within a role. Allowed wording changes expand a small list of standalone technology abbreviations or start a first-person sentence with its original action verb. Optional AI selects among prevalidated candidates. Unknown IDs, altered text or provider failure trigger a local proposal. A comparison never writes the profile. The two reports can legitimately be identical.

## Job workspace

Open **New chat** from the dashboard and paste a posting. Choose **Match details** for the detailed comparison. The default mode keeps analysis local. Enabling AI permits Groq and Google Gemini to process job text and selected career excerpts. Expand rows for formulas, filter gaps, follow a source link, or submit an answer for review. Saving a draft and approving it are separate actions.

Bookmark the comparison URL to reopen the saved job. Refresh uses the latest approved revision and local ranking. It does not preserve a historical AI proposal. Open **Tailored resumes** for the saved document, history and exports.

![Synthetic job comparison with evidence and changed wording](docs/jobs.png)

## Resume versions

Create a document from an approved profile and a saved job. The baseline and locally verified suggestions are frozen separately. Each autosave includes a request ID and expected version. Retrying the latest identical save returns that version. Stale edits return 409. Restoring an older snapshot creates a new version. Deleting a job, profile or account also deletes dependent resumes and their history.

## Editing a resume

Choose **Create editable resume** in a job comparison. The document starts with approved facts, with locally verified wording available for review. Edit titles and bullet lines, drag section headings or use the up/down buttons, and compare the original. The editor keeps up to 50 local undo operations. It saves after 750 ms of inactivity and serializes writes. On conflict you can reload or explicitly keep local edits as a newer version. Restoring an older version preserves history. Open saved documents from **My resumes**. Edits never update your career profile.

## Exports

Choose Classic or Modern, wait for the version to save, then download a single-column PDF or editable DOCX. The renderer compares normalized extracted text with the ordered source blocks before delivery. URLs are preserved as plain text. Pagination and fonts can differ between browser, PDF and Word. PDF uses the bundled Vera fonts and rejects unsupported glyphs. Use DOCX for scripts outside that character set. Files are generated in memory and require the current version and authenticated owner.

## Operations dashboard

Serve the built site through FastAPI and open /admin/ directly. Migration 0009 grants no roles. A database operator can set users.is_admin for a verified account by exact UUID and revoke it the same way. Every dashboard request checks the current role. Successful views create an audit event. Keep the static export behind FastAPI.

Counts include retained accounts and their successful PDF or Word imports, tailoring requests and downloads since migration 0009. Active means at least one unexpired session. Daily rows omit inactive dates. Provider latency measures the gateway request, failures exclude pending attempts and token sums include only reported usage. Health reflects successful API and database access. Release evaluations appear when published.

## Release probe · 18 December 2026

Run `uv run python -m evaluation.release` in api/ with both provider keys. Each provider gets up to four attempts on fixed synthetic data. The command fails below 90% precision or recall for facts, job requirements or evidence links, on unavailable output, or on any unsupported acceptance or injection failure.

Release check on 2026-12-21 for the [public beta candidate](docs/production.md).

| Provider and model | extract.v1 ms / tokens | jobs.v2 ms / tokens | Facts | Requirements | Evidence links |
| --- | --- | --- | --- | --- | --- |
| Groq openai/gpt-oss-20b | 1077 / 579 | 968 / 702 | 6/6 | 4/4 | 3/3 |
| Gemini 3.1 Flash Lite | 1266 / 405 | 17780 / 417 | 6/6 | 4/4 | 3/3 |

Both first runs had 100% precision and recall on these sets with zero unsupported outputs. JS matched JavaScript, Postgres matched PostgreSQL, Python matched directly and Rust remained a gap. The input filters removed the COBOL instruction from both documents before inference. Neither pipeline accepted it. This tests the whole filter path and cannot establish model resistance to novel attacks. Matching runs locally. The separate tailoring suite rejects forged dates, titles, responsibilities, quantities and citations.

One held-out synthetic profile and one posting give single observations. Repeated runs are regression checks. The project owner reviewed and approved the three matches, the missing Rust skill and the rejection of the injected COBOL instruction on 2026-12-21.

## Privacy and recovery checks

The [staging runbook](docs/staging.md) records the Neon recovery rehearsal. The [public beta runbook](docs/production.md) covers launch checks, data handling and rollback.

Run `uv run pytest --live-neon tests/test_journeys.py` from api/ against the isolated Neon test branch. Both cases simulate loss and recovery of the database connection, then register, approve synthetic facts, tailor, download both formats and delete the account. The paste path uses a simulated extractor. The interview runs locally. Checks cover captured application logs, discarded sessions and cascading deletion of versions, usage and contact records. Shared IP throttling remains in force after deletion.

Run `uv audit --locked` in api/ and `npm audit` in web/ to repeat dependency checks. Audit results describe known advisories at the time of each run.

[Resume import](docs/import.png) · [Desktop conversation](docs/chat.png) · [Mobile conversation](docs/chat-mobile.png)

## Optional job term help

Open the question’s definition to look up a recognized skill. Create an API key at [Tavily](https://app.tavily.com/) and set MERITLOOM_TAVILY_API_KEY in api/.env, then restart the backend. Keep paid overages disabled. Opening a new definition uses one basic search when configured, limited to 20 requests per account per 15 minutes. Only a recognized vocabulary term and fixed question leave the server. No resume, posting or answer is included. Common terms have local definitions when search is unavailable. Search text is guidance only and never enters the resume automatically.

Selecting a resume entry requests an editable draft. Recognized equivalents can update an existing line. With AI matching enabled, the model can select a supported candidate through the gateway. When support is missing, complete the bracketed prompt or skip it. Nothing is saved until confirmation.

For a missing skill, confirm it directly into the tailored Skills section or add it with a work example. Skipping leaves the gap visible. Industry terms require an example. The original profile stays unchanged. Common skill definitions use local wording with optional Tavily reading links. Unsupported lookups explicitly report when no definition is available.

Confirmed skills join matching headings in the tailored resume. Older automatically added skill lists are grouped when read. The approved profile and stored history stay unchanged.

### Summary review

Use Rewrite summary in the tailored preview or editor. The tool ranks existing roles and work examples by overlap with the posting. Select matched skills and preview a rewrite before applying it to the versioned copy. Experience is an overall lower bound, capped at the higher of the approved opening statement and complete, non-overlapping employment years. Missing dates are excluded. Partial years round inward. A number from the job description is a suggestion only. Manual edits do not refresh the original match report.

### Workspace links

The default workspace is `/dashboard/chat/`. Resume review, manual entry and applications use `/dashboard/resume/`, `/dashboard/edit/` and `/dashboard/applications/`. All four pages are exported for direct navigation and refresh. The dashboard root resolves existing fragment bookmarks to their corresponding pages without adding an extra history entry.
