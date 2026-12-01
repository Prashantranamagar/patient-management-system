# ---- build: resolve dependencies into an in-project virtualenv with Poetry ----
FROM python:3.12-slim AS build
ENV POETRY_VERSION=2.5.2 \
    POETRY_VIRTUALENVS_IN_PROJECT=true \
    POETRY_NO_INTERACTION=1 \
    PIP_NO_CACHE_DIR=1
RUN pip install "poetry==${POETRY_VERSION}"
WORKDIR /app
COPY pyproject.toml poetry.lock ./
RUN poetry install --only main --no-root

# ---- runtime: virtualenv + source, no Poetry ----
FROM python:3.12-slim
# Build version, reported by GET /health (the deploy pipeline passes the commit SHA).
ARG RELEASE=dev
ENV RELEASE=${RELEASE} \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/app/.venv/bin:${PATH}" \
    FLASK_APP=wsgi.py \
    PORT=5000
WORKDIR /app
RUN useradd --create-home --uid 1000 appuser
COPY --from=build /app/.venv /app/.venv
COPY app ./app
COPY migrations ./migrations
COPY wsgi.py entrypoint.sh ./
USER appuser
EXPOSE 5000
ENTRYPOINT ["./entrypoint.sh"]
