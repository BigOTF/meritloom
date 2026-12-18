# Meritloom

A career assistant for building truthful, job-specific resumes from a reusable, user-approved record of experience.

## Architecture

The planned Next.js workspace talks to a FastAPI service backed by Neon PostgreSQL. AI workflows will propose evidence-linked edits for review. The approved profile remains separate from each application.

## Development

Start with Git, uv and Python 3.12. See [the engineering guide](AGENTS.md) for the implementation sequence and verification rules. Keep credentials in ignored local environment files and use synthetic data for tests.

The project is in development. No public deployment or model benchmarks exist yet.
