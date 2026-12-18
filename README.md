# Meritloom

A career assistant for building truthful, job-specific resumes from a reusable, user-approved record of experience.

## Architecture

The planned Next.js workspace talks to a FastAPI service backed by Neon PostgreSQL. AI workflows will propose evidence-linked edits for review. The approved profile remains separate from each application.

## Development

Start with Git, uv and Python 3.12. See [the engineering guide](AGENTS.md) for the implementation sequence and verification rules. Keep credentials in ignored local environment files and use synthetic data for tests.

The project is in development. No public deployment or model benchmarks exist yet.

## API

From `api/` run the following commands.

```powershell
uv sync --locked
uv run uvicorn app.main:create_app --factory --reload
```

Check [liveness](http://127.0.0.1:8000/api/health) or browse [local API docs](http://127.0.0.1:8000/api/docs). Configuration defaults to development. Set MERITLOOM_ENVIRONMENT=production to disable the schema and interactive docs.

Run verification from `api/` with `uv run ruff check .`, `uv run ruff format --check .` and `uv run pytest`.
