FROM node:24-bookworm-slim AS frontend
WORKDIR /work/web
COPY web/package*.json ./
RUN npm ci --no-audit
COPY web/ .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM python:3.12-slim-bookworm
COPY --from=ghcr.io/astral-sh/uv:0.13.9 /uv /usr/local/bin/uv
WORKDIR /work/api
COPY api/pyproject.toml api/uv.lock ./
RUN uv sync --locked --no-dev --no-install-project
COPY api/app ./app
COPY api/migrations ./migrations
COPY api/alembic.ini ./
COPY --from=frontend /work/web/out /work/web/out
ENV MERITLOOM_ENVIRONMENT=production PYTHONDONTWRITEBYTECODE=1
USER 10001:10001
EXPOSE 8000
CMD ["/work/api/.venv/bin/python", "-m", "uvicorn", "app.main:create_app", "--factory", "--host", "0.0.0.0", "--port", "8000", "--no-access-log"]
