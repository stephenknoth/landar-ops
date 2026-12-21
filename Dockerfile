# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS frontend-build
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY frontend/ ./
ARG VITE_ANALYTICS_SITE_ID
RUN npm run build

FROM python:3.12-slim-bookworm AS runtime
COPY --from=ghcr.io/astral-sh/uv:0.8.22 /uv /uvx /usr/local/bin/

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_PYTHON_DOWNLOADS=never \
    UV_LINK_MODE=copy \
    UV_CACHE_DIR=/tmp/uv-cache \
    LANDAR_FRONTEND=/app/frontend/dist \
    LANDAR_DB=/data/landar.sqlite3

WORKDIR /app/backend
COPY backend/pyproject.toml backend/uv.lock ./
RUN --mount=type=cache,target=/tmp/uv-cache \
    uv sync --locked --no-dev --no-install-project --python /usr/local/bin/python

RUN groupadd --system --gid 10001 landar \
    && useradd --system --uid 10001 --gid landar --home-dir /app landar \
    && mkdir -p /data \
    && chown landar:landar /data

COPY backend/app ./app
COPY --from=frontend-build /build/frontend/dist /app/frontend/dist

ARG APP_COMMIT=unknown
LABEL org.opencontainers.image.revision=$APP_COMMIT \
      org.opencontainers.image.source="https://github.com/stephenknoth/landar-ops"

USER landar
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD ["uv", "run", "--no-sync", "python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=3)"]
CMD ["uv", "run", "--no-sync", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1", "--proxy-headers", "--forwarded-allow-ips", "*"]
