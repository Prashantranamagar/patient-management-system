# Patient Management System

[![CI](https://github.com/Prashantranamagar/patient-management-system/actions/workflows/ci.yml/badge.svg)](https://github.com/Prashantranamagar/patient-management-system/actions/workflows/ci.yml)

A Flask REST API and an Angular dashboard for recording patient checks. The server computes every patient's status (**Pending**, **Checked** or **Failed**) from an ordered set of rules. The dashboard reads and writes only through the API.

| | URL |
| --- | --- |
| Dashboard | https://patient-intake-web-main.onrender.com |
| API | https://patient-intake-api-main.onrender.com/patients |
| Swagger UI | https://patient-intake-api-main.onrender.com/docs |

> Free hosting: the services sleep after 15 minutes idle, so the first request after a quiet spell can take up to a minute. There is no login, so don't enter real patient data.

## Contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Quick start (Docker)](#quick-start-docker)
- [Local development](#local-development)
- [Demo data](#demo-data)
- [Configuration](#configuration)
- [Testing](#testing)
- [Deployment](#deployment)
- [API](#api)
- [Security](#security)
- [Design notes](#design-notes)
- [Project structure](#project-structure)

## Features

- **REST API** with full CRUD, batch upsert with per-item results, server-side search and paging, and Swagger documentation.
- **Status rules engine.** A standalone function that computes the status on every create and update. A client-sent status is always ignored.
- **Dashboard:**
  - Table and card layouts.
  - Search and page kept in the URL.
  - Detail, create and edit pages.
  - Delete with confirmation.
  - JSON/CSV batch import.
  - Light and dark themes.
  - A live status summary in the top bar.
- **Production hardening:**
  - Rate limiting backed by Redis.
  - Strict security headers, and a per-request nonce CSP on the dashboard.
  - Request size limits.
  - Health probes.
  - Non-root containers.
- **CI/CD.** Lint and tests (unit, integration and end-to-end) on every push. Then images are built once, pushed to GHCR and deployed to Render, followed by smoke tests.

## Tech stack

| Area | Technology |
| --- | --- |
| Backend | Python 3.12, Flask, Flask-RESTX, SQLAlchemy 2, Alembic (Flask-Migrate), Pydantic v2, Flask-Limiter, gunicorn, Poetry |
| Frontend | Angular 22 (standalone, signals, strict TypeScript), Bootstrap 5.3, ng-bootstrap |
| Data | PostgreSQL, Redis |
| Testing | pytest, Vitest, Playwright |
| Delivery | Docker, Docker Compose, nginx, GitHub Actions, GHCR, Render, Neon, Upstash |

## Quick start (Docker)

Requires Docker with the Compose plugin.

```bash
docker compose up --build -d --wait
docker compose exec api flask seed        # optional: add 30 demo patients
```

| Service | URL |
| --- | --- |
| Dashboard | http://localhost:8081 |
| API | http://localhost:5000/patients |
| Swagger UI | http://localhost:5000/docs |

Migrations run automatically when the API starts. Stop with `docker compose down`. Add `-v` to also delete the database.

## Local development

Requires Python 3.12–3.14 with [Poetry](https://python-poetry.org/docs/#installation) 2.x, and Node.js 22.22+ or 24+.

```bash
# Database (Postgres on localhost:5433)
docker compose up -d db

# API: http://localhost:5000
cd backend
cp .env.example .env
poetry install
poetry run flask db upgrade
poetry run flask seed                     # optional demo data
poetry run flask run --port 5000

# Dashboard: http://localhost:4200 (in a second terminal)
cd frontend
npm ci
npm start
```

## Demo data

`flask seed` creates realistic patients through the normal service layer, so validation and status rules apply. The data is deterministic, and it covers all three statuses, including records that break each rule.

```bash
poetry run flask seed                     # add 30 patients
poetry run flask seed --count 100         # add 100 patients
poetry run flask seed --clear --yes       # delete ALL patients first, then seed
poetry run flask seed --print-json        # print the data instead of saving it
```

Load the same data into a deployed instance through its API:

```bash
poetry run flask seed --print-json \
  | curl -X POST https://<api-host>/patients/upsert-batch \
      -H 'Content-Type: application/json' --data-binary @-
```

## Configuration

Settings come from environment variables. `backend/.env.example` and the root `.env.example` (used by Docker Compose) list them all.

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | local Compose Postgres | PostgreSQL connection string; `postgres://` URLs are accepted. |
| `CORS_ORIGINS` | `http://localhost:4200` | Comma-separated dashboard origins allowed to call the API. |
| `RATELIMIT_STORAGE_URI` | `memory://` | Rate-limit store. Use `redis://` or `rediss://` (TLS) in production. |
| `RATE_LIMIT_DEFAULT` / `_WRITE` / `_BATCH` | `300` / `60` / `10 per minute` | Per-client limits for all requests, for writes, and for batch import. |
| `CLIENT_IP_HEADER` | empty | Edge header that carries the real client IP, such as `CF-Connecting-IP` on Render. |
| `TRUSTED_PROXY_COUNT` | `0` | Fixed number of trusted proxies, used instead of `CLIENT_IP_HEADER`. |
| `HSTS_ENABLED` | `false` | Send HSTS. Enable only over HTTPS. |
| `SWAGGER_ENABLED` | `true` | Serve Swagger UI at `/docs`. |
| `MAX_CONTENT_LENGTH` / `MAX_BATCH_ITEMS` | `1048576` / `500` | Request body size and batch size limits. |
| `WEB_CONCURRENCY` | `2` | gunicorn workers (4 threads each). |
| `API_BASE_URL` | `http://localhost:5000` | Dashboard **build argument**: the API URL the browser calls. |

## Testing

| Suite | Command | Count |
| --- | --- | --- |
| Backend: rules engine, API, security, seed | `cd backend && poetry run pytest` (needs `docker compose up -d db`) | 95 |
| Frontend unit tests | `cd frontend && npm test` | 22 |
| End-to-end, desktop and mobile | `cd frontend && npx playwright install chromium && E2E_BASE_URL=http://localhost:8081 npm run e2e` | 22 |

The backend suite rebuilds a test database from the real migrations, so it tests them too.

## Deployment

Every push to `main` runs `.github/workflows/ci.yml`:

1. **Lint** the workflows (actionlint, shellcheck).
2. **Test:** backend, frontend, and end-to-end against the Docker stack.
3. **Build** both images once for `linux/amd64` and push them to GHCR, tagged with the commit SHA.
4. **Deploy** to Render through deploy hooks:
   - The API goes first. It runs migrations on start, and the pipeline waits until `/health` reports the new release.
   - Then the dashboard, which reports its release in an `X-Release` header.
5. **Smoke-test** the live URLs: security headers, rate limiting, caching and CORS.

**Rollback.** Go to Actions → CI → Run workflow on `main` and set `sha` to an earlier release. The pipeline redeploys that commit's images without rebuilding.

**Hosting (free tiers):**

| Component | Host |
| --- | --- |
| API and dashboard | Render web services, from private GHCR images |
| PostgreSQL | Neon |
| Redis | Upstash |

<details>
<summary>One-time setup for a new environment</summary>

1. **Neon:** create a database and copy the direct (non-pooler) connection string.
2. **Upstash:** create a Redis database and copy its URL as `rediss://…`. Upstash only accepts TLS.
3. **Render registry credential:** add one for `ghcr.io`, using a GitHub token with only the `read:packages` scope.
4. **Render services:** create two free web services from the images `ghcr.io/<owner>/patient-intake-api:main` and `…/patient-intake-web:main`, with auto-deploy off. Health checks: `/health/ready` for the API, `/` for the dashboard. API environment variables:
   - `DATABASE_URL`
   - `RATELIMIT_STORAGE_URI`
   - `CORS_ORIGINS=https://<dashboard-host>`
   - `CLIENT_IP_HEADER=CF-Connecting-IP`
   - `HSTS_ENABLED=true`
   - `WEB_CONCURRENCY=1`
5. **GitHub environment `production`:**
   - Secrets: `RENDER_API_DEPLOY_HOOK` and `RENDER_WEB_DEPLOY_HOOK`, the deploy hook URLs.
   - Variables: `API_PUBLIC_URL` and `WEB_PUBLIC_URL`.
6. **First deploy:** run the CI workflow on `main`.

Until step 5 is done, the pipeline builds and pushes the images and skips the deploy.

</details>

## API

Swagger UI at `/docs`; OpenAPI spec at `/swagger.json`.

| Method | Endpoint | Result |
| --- | --- | --- |
| GET | `/patients` | 200: every patient, ordered by id |
| GET | `/patients?search=&page=&per_page=` | 200: `{items, total, page, per_page}` |
| POST | `/patients` | 201 created · 400 invalid |
| GET | `/patients/<id>` | 200 · 404 |
| PUT | `/patients/<id>` | 200: full replace of the input fields · 400 · 404 |
| DELETE | `/patients/<id>` | 204 · 404 |
| POST | `/patients/upsert-batch` | 200: `{success, failed}` (each item succeeds or fails on its own) · 400 if the body is not a list |
| GET | `/health`, `/health/ready` | Liveness (with release) and readiness (database) |

Errors are JSON: `{"message": "..."}`. A 400 also includes `errors` keyed by field. A 429 includes `Retry-After`.

**Status rules.** Checked in order; the first match wins.

1. Age below 0 or above 120: **Failed**
2. Name contains a digit or is shorter than 2 characters: **Failed**
3. `check_datetime` is in the future: **Failed**
4. Notes contain "urgent" (any case): **Checked**
5. Anything else: **Pending**

A patient that breaks a rule is stored with status Failed. Only malformed input is rejected with 400:
- a wrong type (`age` must be a JSON integer);
- a missing required field;
- an unparseable datetime;
- an unknown blood group;
- a client-sent `id` on create;
- text that is too long.

Datetimes are ISO 8601. Values without an offset are treated as UTC, and all datetimes are returned as naive UTC.

## Security

- **Rate limits** per client IP, counted in Redis. The batch endpoint has the strictest limit.
- **Input validation:** strict type checks, size limits, and parameterised SQL everywhere.
- **API headers:**
  - `default-src 'none'` CSP;
  - `nosniff`, `DENY` framing, `no-referrer`;
  - HSTS;
  - `Cache-Control: no-store` on patient data.
- **Dashboard headers:** a nonce-based CSP with no inline scripts, and self-hosted fonts and icons.
- **CORS:** an exact allow-list of origins.
- **Errors:** generic responses only; details stay in server logs.
- **Containers:** non-root, all Linux capabilities dropped, Redis and Postgres kept off the public network.
- **Supply chain:** locked dependencies, Dependabot, `npm audit`, and third-party actions pinned to commit SHAs.

**Before handling real patient data:**
- add authentication and authorization (the API contract has none);
- add an audit log;
- use encrypted backups;
- keep secrets in a managed secret store.

## Design notes

- **Architecture.** The API is split into Models, Services and Resources. Resources only parse requests and shape responses. Services own validation, the status rules and persistence. The rules engine, `evaluate_patient_status`, has no framework dependencies.
- **Shared state: signals, not a BehaviorSubject.** A root `PatientStore` holds every patient in a signal, and updates it from each create, edit, delete or import response. The top-bar summary is a `computed()` over that signal. It updates instantly, without polling, and without any parent–child link or `@Input`/`@Output` between the components. I chose signals for synchronous reads, memoised derived state, and Angular's zoneless change detection. RxJS still handles HTTP and the debounced search.
- **Server-side search and paging** is an optional API extension that the dashboard uses. A plain `GET /patients` still returns the full array.
- **Assumptions:**
  - PUT and batch items with an `id` are full replaces, so omitted optional fields become `null`.
  - An unknown `id` in a batch fails with "not found".
  - Input is never trimmed or coerced.
  - The status reflects the moment of saving.
  - The form takes local time and sends UTC.
- **Swagger notes.** Swagger 2.0 can declare only one response shape per status code, so the endpoint description documents the paged envelope. It has no `nullable`, so `notes` and `blood_group` are documented as optional.

## Project structure

```
backend/
  app/models/        SQLAlchemy model
  app/services/      status rules, validation, business logic
  app/resources/     /patients and /health endpoints (Flask-RESTX)
  app/seed.py        `flask seed` demo data
  migrations/        Alembic migrations
  tests/             pytest suite
frontend/
  src/app/core/      API client, signals store, helpers
  src/app/layout/    app shell, top bar, status summary, theme
  src/app/features/  patient list, detail, form, import
  e2e/               Playwright tests
.github/             CI/CD workflow, deploy script, Dependabot
docker-compose.yml   Postgres, Redis, API, dashboard
```
