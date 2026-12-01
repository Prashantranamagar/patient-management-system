# Patient Intake — Patient Management System

A Flask REST API (`/backend`) and an Angular dashboard (`/frontend`) for recording patient checks. The server computes every patient's **status** (Pending, Checked or Failed) from an ordered set of rules. The dashboard lists, searches, views, creates, edits, deletes and bulk-imports patients through the API only; it never decides a status itself.

| Part | Stack |
| --- | --- |
| Backend | Python 3.12+, Flask, Flask-RESTX (Swagger), SQLAlchemy 2, Alembic via Flask-Migrate, Pydantic v2, Flask-Limiter, PostgreSQL, Redis, Poetry, gunicorn |
| Frontend | Angular 22 (standalone components, signals, strict TypeScript), Bootstrap 5.3 with a custom design system, ng-bootstrap, IBM Plex Sans, Vitest, Playwright |
| Delivery | Docker (non-root images), Docker Compose, nginx (unprivileged) with a nonce-based CSP, GitHub Actions CI/CD to Render via GHCR, Dependabot |

**Live demo** (free hosting, see [Free hosting](#free-hosting-render--neon--upstash)):

| What | URL |
| --- | --- |
| Dashboard | https://patient-intake-web-main.onrender.com |
| API | https://patient-intake-api-main.onrender.com/patients |
| Swagger UI | https://patient-intake-api-main.onrender.com/docs |

Free instances sleep after 15 minutes without traffic, so the first request after a quiet spell can take up to a minute. The demo has no login: don't enter real patient data.

## Contents

1. [Architecture](#architecture)
2. [Quick start with Docker](#quick-start-with-docker)
3. [Local development](#local-development)
4. [Configuration](#configuration)
5. [Security](#security)
6. [Rate limiting](#rate-limiting)
7. [Deployment](#deployment)
8. [Operations](#operations)
9. [Migrations](#migrations)
10. [Tests and CI](#tests-and-ci)
11. [API](#api)
12. [Frontend](#frontend)
13. [Assumptions, extras and omissions](#assumptions-extras-and-omissions)

---

## Architecture

```
 Browser ──HTTPS──▶ TLS terminator / load balancer (production)
    │                      │
    │  static app          │  JSON API
    ▼                      ▼
 web: nginx (unprivileged)     api: gunicorn + Flask ──────▶ db: PostgreSQL
  - Angular bundle              - Resources (HTTP, Swagger)
  - CSP with per-request nonce  - Services (validation, rules, persistence)
  - security headers            - Models (SQLAlchemy) ◀── Alembic migrations
                                - Flask-Limiter ───────────▶ redis: shared rate-limit counters
```

```
.
├── backend/                Flask API
│   ├── app/models/         SQLAlchemy model (Patient)
│   ├── app/services/       Status rules engine, input validation, business operations
│   ├── app/resources/      Flask-RESTX namespaces: /patients, /health
│   ├── app/security.py     Security headers
│   ├── migrations/         Alembic (Flask-Migrate)
│   └── tests/              pytest: rules, API, security
├── frontend/               Angular dashboard
│   ├── src/app/core/       API client, signals store, helpers, toasts
│   ├── src/app/layout/     App shell: sidebar, top bar, status summary, theme
│   ├── src/app/features/   Patient list, detail, form, import
│   ├── e2e/                Playwright tests
│   └── nginx.conf.template Runtime web server config (CSP, caching, SPA fallback)
├── docker/                 Postgres init script (creates the test database)
├── docker-compose.yml      Postgres + Redis + API + dashboard
├── .github/                CI workflow and Dependabot
├── GLOSSARY.md             Domain vocabulary
└── .scratch/               Planning: decision map and spec
```

The backend follows **Models → Services → Resources**. Resources only parse requests and shape responses. Services own validation, the status rules and persistence. The rule engine (`evaluate_patient_status`) is a pure function with no Flask or database dependency.

---

## Quick start with Docker

You need Docker with the Compose plugin.

```bash
docker compose up --build
```

| What | URL |
| --- | --- |
| Dashboard | http://localhost:8081 |
| API | http://localhost:5000/patients |
| Swagger UI | http://localhost:5000/docs |
| Health | http://localhost:5000/health and `/health/ready` |
| Postgres | `127.0.0.1:5433`, user, password and database `patients` |

The API container applies migrations (`flask db upgrade`) before it starts. Compose waits for Postgres and Redis to be healthy before starting the API, and for the API to be healthy before starting the dashboard.

Stop with `docker compose down`. Add `-v` to also delete the database volume, which permanently removes all stored patients.

To change credentials or limits, copy `.env.example` to `.env` next to `docker-compose.yml` and edit it. If you move the dashboard to another port or host, update `CORS_ORIGINS`. If you move the API, update `API_BASE_URL` and rebuild the `web` image.

---

## Local development

### Backend

Requires Python 3.12–3.14 and [Poetry](https://python-poetry.org/docs/#installation) 2.x.

```bash
docker compose up -d db                 # Postgres on 127.0.0.1:5433 (also creates patients_test)
cd backend
cp .env.example .env                    # defaults match docker compose
poetry install
poetry run flask db upgrade
poetry run flask run --port 5000        # http://localhost:5000/docs
```

Local runs use in-memory rate-limit counters unless you point `RATELIMIT_STORAGE_URI` at Redis (`docker compose up -d redis` does not publish a port; add one locally if you want to try it).

### Frontend

Requires Node.js `^22.22.3`, `^24.15.0` or `>=26`.

```bash
cd frontend
npm ci
npm start                               # http://localhost:4200, calls http://localhost:5000
```

`ng serve` does not send the production CSP; the nginx image does.

---

## Configuration

All configuration comes from the environment. Nothing secret is committed; `.env` files are git-ignored.

### API (`backend`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql+psycopg://patients:patients@localhost:5433/patients` | SQLAlchemy URL. `postgres://` and `postgresql://` URLs, as most hosts issue them, are switched to the psycopg 3 driver automatically. |
| `CORS_ORIGINS` | `http://localhost:4200` | Comma-separated browser origins allowed to call the API. Exact `scheme://host[:port]` values; never `*` in production. |
| `RATELIMIT_STORAGE_URI` | `memory://` | Rate-limit counter store. Use `redis://host:6379/0` whenever more than one process serves the API. |
| `RATE_LIMIT_DEFAULT` | `300 per minute` | Limit for every endpoint, per client IP. |
| `RATE_LIMIT_WRITE` | `60 per minute` | Limit for `POST /patients`, `PUT` and `DELETE /patients/<id>`. |
| `RATE_LIMIT_BATCH` | `10 per minute` | Limit for `POST /patients/upsert-batch`. |
| `RATELIMIT_ENABLED` | `true` | Master switch for rate limiting. |
| `TRUSTED_PROXY_COUNT` | `0` | Number of reverse proxies whose `X-Forwarded-For` / `X-Forwarded-Proto` are trusted. Set it to match your load balancer chain, or every client shares one rate-limit bucket. Use it only when the hop count is fixed. |
| `CLIENT_IP_HEADER` | *(empty)* | Header that an edge proxy sets to the real client IP, overwriting anything the client sent: for example `CF-Connecting-IP` on Render, which sits behind Cloudflare. Rate limits key on it when present. Set it only when every request goes through that proxy. |
| `MAX_CONTENT_LENGTH` | `1048576` | Largest request body in bytes. Bigger bodies get 413. |
| `MAX_BATCH_ITEMS` | `500` | Largest batch upsert list. |
| `SWAGGER_ENABLED` | `true` | Serve Swagger UI at `/docs`. The task requires it; you can turn it off in hardened environments. |
| `HSTS_ENABLED` | `false` | Send `Strict-Transport-Security`. Enable only when the API is served over HTTPS. |
| `PORT` | `5000` | Listening port inside the container. |
| `WEB_CONCURRENCY` | `2` | gunicorn worker processes (each with 4 threads). |
| `TEST_DATABASE_URL` | `postgresql+psycopg://patients:patients@localhost:5433/patients_test` | Database the pytest suite **wipes and rebuilds**. Never point it at real data. |

### Dashboard (`frontend`)

| Variable | When | Default | Purpose |
| --- | --- | --- | --- |
| `API_BASE_URL` | Docker **build argument** | `http://localhost:5000` | API URL the browser calls. Written into `src/environments/environment.ts`, and used as the default `CSP_CONNECT_SRC`. |
| `CSP_CONNECT_SRC` | container runtime | value of `API_BASE_URL` | Extra origins allowed in the CSP `connect-src`. Must include the API origin. |
| `PORT` | container runtime | `8080` | nginx listening port. |

The Angular code reads the API URL only from `src/environments/environment*.ts`; no component or service hard-codes it.

### Compose (`.env` next to `docker-compose.yml`)

`POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `CORS_ORIGINS`, `API_BASE_URL`, `RATE_LIMIT_*`. See `.env.example`.

---

## Security

### Controls in place

| Area | Control |
| --- | --- |
| Abuse and DoS | Per-IP rate limits with Redis-backed shared counters; stricter limits on writes and batch import; 1 MB body cap (413); batch cap of 500 items; text caps of 200 characters for `name` and 5000 for `notes`. |
| Input validation | Pydantic v2 with strict types: no coercion, unknown fields ignored, a client-sent `status` never trusted, enum-checked blood group, ISO 8601 datetimes only. SQLAlchemy parameterises every query; search escapes `%` and `_`. |
| Error handling | Every error is JSON `{"message": ...}`. Unexpected exceptions are logged server-side and return a generic `Internal server error`, never a stack trace or SQL. |
| API headers | `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`. Optional HSTS. Swagger UI gets a separate policy that lets it render. |
| Patient data caching | `Cache-Control: no-store` on every `/patients` response, so browsers and shared caches keep no copy. |
| CORS | Explicit origin allow-list, only the methods and headers the dashboard uses, preflight cached for 10 minutes. Unknown origins get no CORS grant. |
| Dashboard CSP | `script-src 'self'` (no inline scripts at all), `style-src 'self' 'nonce-…'` with a fresh 128-bit nonce per request, `connect-src` limited to the API, `frame-ancestors 'none'`, `object-src 'none'`. Fonts and icons are self-hosted, so no third-party origins are needed. |
| Client IPs behind proxies | `ProxyFix` trusts exactly `TRUSTED_PROXY_COUNT` hops, or rate limits key on an edge-set header (`CLIENT_IP_HEADER`, e.g. Cloudflare's `CF-Connecting-IP`), so clients cannot spoof `X-Forwarded-For` to dodge limits. |
| Containers | API runs as an unprivileged user; dashboard uses `nginx-unprivileged`; all capabilities dropped; `no-new-privileges`; Postgres published on `127.0.0.1` only; Redis not published at all; `server_tokens off`. |
| Database | Connection health checks (`pool_pre_ping`); credentials only from the environment. |
| Supply chain | Locked dependencies (`poetry.lock`, `package-lock.json`), Dependabot for pip, npm, Docker and Actions, and `npm audit` in CI. |

### Known gaps: fix before storing real patient data

These are out of the task's scope, but they matter for anything holding real health information.

1. **Authentication and authorization.** The API contract in the task has no auth, so every endpoint is open to anyone who can reach it. Before real use, put the API behind an identity provider. A typical setup is OIDC: the dashboard signs users in, and a gateway or Flask middleware validates JWTs and checks roles (for example, read-only versus clinician). Restrict network access to the API until then.
2. **TLS.** The containers serve plain HTTP. Terminate TLS at a load balancer or CDN, redirect HTTP to HTTPS, and set `HSTS_ENABLED=true`.
3. **Audit trail.** There is no record of who changed what. Health data usually needs an append-only audit log.
4. **Encryption at rest and backups.** Use a managed Postgres with encrypted storage, automated backups and point-in-time recovery.
5. **Secrets.** Use your platform's secret store for `DATABASE_URL` and the Postgres password. The compose defaults are for local use only.

### Reporting a vulnerability

Please report security issues privately to the repository owner rather than in a public issue.

---

## Rate limiting

Limits use Flask-Limiter with a moving-window strategy, keyed by client IP.

| Endpoint | Default limit |
| --- | --- |
| Everything | 300 per minute |
| `POST /patients`, `PUT` and `DELETE /patients/<id>` | 60 per minute (in addition) |
| `POST /patients/upsert-batch` | 10 per minute (in addition) |
| `/health`, `/health/ready` | not limited |

Every limited response carries `X-RateLimit-Limit`, `X-RateLimit-Remaining` and `X-RateLimit-Reset`. A request over the limit gets:

```http
HTTP/1.1 429 Too Many Requests
Retry-After: 42
Content-Type: application/json

{"message": "10 per 1 minute"}
```

The dashboard turns a 429 into "Too many requests. Try again in 42 seconds." CORS exposes these headers to the browser.

**Storage.** With several gunicorn workers or instances, counters must be shared, so compose runs Redis and sets `RATELIMIT_STORAGE_URI=redis://redis:6379/0`. Redis keeps nothing on disk; losing it only resets the counters. If Redis becomes unreachable, the API falls back to per-process in-memory limits instead of failing requests.

**Behind a proxy.** Rate limits must key on the real client IP, not the proxy's.

- Behind a fixed chain of proxies (for example one load balancer), set `TRUSTED_PROXY_COUNT` to the number of hops.
- Behind an edge network with a varying number of hops, set `CLIENT_IP_HEADER` to the header the edge sets with the client IP. Render needs this: it sits behind Cloudflare, so use `CF-Connecting-IP` and leave `TRUSTED_PROXY_COUNT` at `0`. Cloudflare overwrites that header, so clients can't forge it. A counted `X-Forwarded-For` doesn't work on Render: the number of hops varies, so counters scatter across proxy addresses.

Tune the limits with the `RATE_LIMIT_*` variables, using Flask-Limiter syntax such as `100 per minute` or `1000 per hour;50 per minute`.

---

## Deployment

### Production checklist

- [ ] Managed PostgreSQL with backups; `DATABASE_URL` set from a secret.
- [ ] Managed Redis (or a Redis container on a private network); `RATELIMIT_STORAGE_URI` set.
- [ ] TLS terminated in front of both services; `HSTS_ENABLED=true` on the API.
- [ ] `CORS_ORIGINS` set to the dashboard's exact HTTPS origin.
- [ ] Dashboard image built with `API_BASE_URL=https://<api host>`.
- [ ] Rate limits key on the real client IP: `TRUSTED_PROXY_COUNT` matches a fixed proxy chain, or `CLIENT_IP_HEADER` names the edge's client-IP header.
- [ ] Health checks wired: liveness `/health`, readiness `/health/ready`.
- [ ] Postgres and Redis not reachable from the internet.
- [ ] Authentication in front of the API (see [Known gaps](#known-gaps-fix-before-storing-real-patient-data)).
- [ ] Decide whether Swagger stays public (`SWAGGER_ENABLED`).

### Free hosting: Render + Neon + Upstash

The live demo runs entirely on free tiers, and GitHub Actions deploys every commit that passes CI on `main`.

| Component | Host (free plan) | What the free plan means |
| --- | --- | --- |
| API, dashboard | [Render](https://render.com) web services, from Docker images | 512 MB RAM. Each service sleeps after 15 minutes without traffic, and the first request then takes up to about a minute. Both services share 750 instance-hours a month. |
| PostgreSQL | [Neon](https://neon.com) | 1 GB per project. Compute scales to zero when idle. It does not expire (Render's free Postgres is deleted after 30 days). |
| Redis (rate limits) | [Upstash](https://upstash.com) | 256 MB, 500K commands a month. If the quota runs out, the API falls back to per-process limits. |
| Images | GitHub Container Registry (GHCR) | Private images `ghcr.io/prashantranamagar/patient-intake-api` and `-web`. |

Free tiers change; check each provider's pricing page before relying on these numbers. Render advises against free instances for production, so this setup is a demo, not a home for real patient data (see [Known gaps](#known-gaps-fix-before-storing-real-patient-data)).

#### How the pipeline works

`.github/workflows/ci.yml` runs on every push to `main`:

1. **Tests.** Workflow lint (actionlint, shellcheck), then backend tests, frontend tests and build, and end-to-end on the Docker stack. Any failure stops the run before anything is deployed.
2. **Build once.** The `deploy` job builds both images for `linux/amd64` and pushes them to GHCR, tagged with the commit SHA and `main`. The SHA is baked into each image as its release.
3. **Deploy in order.** `.github/scripts/deploy-render.sh` calls the API's Render deploy hook with that exact image. It waits until `GET /health` reports the new release and `/health/ready` is 200; migrations run as the API starts. Then it deploys the dashboard the same way and waits for its `X-Release` header.
4. **Smoke tests.** The script checks:
   - the dashboard's CSP has a nonce;
   - the API is ready;
   - `GET /patients` is rate limited and not cacheable;
   - CORS allows the dashboard's origin.

Only one deploy runs at a time, and a new push never cancels a deploy halfway. Until Render is configured, the job only builds and pushes the images and says so in the run summary.

#### One-time setup

Do this once, signed in to the `prashantranamagar` GitHub account.

1. **Neon.** Create a project (pick the region closest to your Render region) and a database called `patients`. Copy the **direct** connection string (not the pooled one), which looks like `postgresql://user:pass@ep-xxx.region.aws.neon.tech/patients?sslmode=require`.
2. **Upstash.** Create a Redis database with TLS on. Copy its URL, which looks like `rediss://default:<password>@<host>:6379`.
   Upstash's console often shows a `redis-cli --tls -u redis://…` command. Change `redis://` to **`rediss://`** (two s's): Upstash only accepts TLS, and a plain `redis://` URL fails with "Connection closed by server".
3. **First image push.** Push to `main` and let CI go green. The `deploy` job pushes `…-api:main` and `…-web:main` to GHCR, built with `API_BASE_URL=http://localhost:5000` because the live URL isn't known yet. Step 8 fixes that.
4. **Registry token.** On GitHub, create a classic personal access token with only the `read:packages` scope. In Render, add it under Settings → Registry Credentials, for `ghcr.io` with username `prashantranamagar`.
5. **Render API service.** New → Web Service → Existing image: `ghcr.io/prashantranamagar/patient-intake-api:main` with the registry credential. Choose the Free instance type.
   - Health check path: `/health/ready`.
   - Auto-deploy: off.
   - Environment variables:

     | Variable | Value |
     | --- | --- |
     | `DATABASE_URL` | Neon connection string |
     | `RATELIMIT_STORAGE_URI` | Upstash `rediss://…` URL |
     | `CORS_ORIGINS` | `https://<dashboard-service>.onrender.com` (fill in after step 6) |
     | `HSTS_ENABLED` | `true` |
     | `CLIENT_IP_HEADER` | `CF-Connecting-IP` |
     | `WEB_CONCURRENCY` | `1` |
6. **Render dashboard service.** Same steps with image `ghcr.io/prashantranamagar/patient-intake-web:main`. Health check path: `/`. Auto-deploy: off. No environment variables are needed; Render sets `PORT`, and nginx uses it.
7. **Deploy hooks.** In each Render service, go to Settings → Deploy Hook and copy the URL.
8. **GitHub environment.** In the repository, go to Settings → Environments → New environment `production`, and add:

   | Kind | Name | Value |
   | --- | --- | --- |
   | Secret | `RENDER_API_DEPLOY_HOOK` | API deploy hook URL |
   | Secret | `RENDER_WEB_DEPLOY_HOOK` | Dashboard deploy hook URL |
   | Variable | `API_PUBLIC_URL` | `https://<api-service>.onrender.com` |
   | Variable | `WEB_PUBLIC_URL` | `https://<dashboard-service>.onrender.com` |

   Optionally, add yourself as a required reviewer, so that every deploy waits for your approval.
9. **First real deploy.** Go to Actions → CI → Run workflow on `main`, leaving `sha` empty. The dashboard is rebuilt with the live API URL and both services are deployed. Watch the job summary.
10. **Verify.**
    - Open the dashboard URL and Swagger at `<api>/docs`.
    - Optionally, run the end-to-end suite against the live dashboard: `cd frontend && E2E_BASE_URL=https://<dashboard>.onrender.com npm run e2e`. Free instances are slow to wake, so expect some timeouts on the first run.

Deploy hook URLs are credentials: anyone holding one can trigger a deploy. They live only in the GitHub environment secrets. If one leaks, regenerate it in Render and update the secret.

#### Rolling back

Go to Actions → CI → Run workflow on `main`, with `sha` set to an earlier commit that this pipeline deployed (7–40 hex characters). The tests run, then the deploy job skips the build and redeploys the images already in GHCR for that SHA. Only commits built by the pipeline can be redeployed. To go forward again, run it with `sha` empty.

Database migrations do not roll back automatically. Keep migrations backward-compatible (add first, remove later) so that an older API still works with a newer schema.

#### Free-tier tips

- Don't use uptime pingers to keep instances awake. They use up the shared 750 hours, and Render discourages them.
- Neon's direct connection runs migrations in a normal session. Keep it for the API, since one worker with 4 threads needs only a few connections.
- If the API keeps restarting with out-of-memory errors, keep `WEB_CONCURRENCY=1`.

### Reference setup: containers on a PaaS (Render, Fly.io, Railway, ECS, Cloud Run)

**API**

1. Create a web service from `backend/Dockerfile`. It listens on `$PORT`.
2. Attach managed Postgres and Redis, and set:
   ```
   DATABASE_URL=<from the platform>
   RATELIMIT_STORAGE_URI=redis://<host>:6379/0
   CORS_ORIGINS=https://dashboard.example.com
   TRUSTED_PROXY_COUNT=1          # fixed single load balancer; on Render use CLIENT_IP_HEADER=CF-Connecting-IP instead
   HSTS_ENABLED=true
   ```
3. Health check path: `/health/ready`.
4. Migrations run on every container start, and `flask db upgrade` is idempotent. Alembic takes no lock, though, so don't let several new instances run a pending migration at the same time. Either roll out one instance first, or run `flask db upgrade` as a separate release step (for example, Render's pre-deploy command) and remove it from `entrypoint.sh`. For zero-downtime changes, keep migrations backward-compatible: add first, remove in a later release.

**Dashboard**

1. Build `frontend/Dockerfile` with `--build-arg API_BASE_URL=https://api.example.com`.
2. Run it as a web service on `$PORT` (default 8080). Health check path: `/`.

```bash
docker build -t patient-dashboard --build-arg API_BASE_URL=https://api.example.com ./frontend
docker run -p 8080:8080 patient-dashboard
```

### Static hosting (Netlify, Vercel)

The dashboard is a static bundle, so you can host `dist/frontend/browser` directly: set `apiBaseUrl` in `src/environments/environment.ts`, run `npm ci && npx ng build`, publish the folder, and add an SPA rewrite of every path to `/index.html`.

The trade-off is the CSP. The per-request style nonce needs nginx to rewrite `index.html`, and static hosts can't do that. On a static host, set the security headers in the host's config, and use `style-src 'self' 'unsafe-inline'` instead of the nonce. Prefer the container if you want the strict policy.

### Scaling

The API is stateless: scale by adding instances or `WEB_CONCURRENCY`. Rate limits stay correct because the counters live in Redis. The dashboard is static and can sit behind a CDN; fingerprinted assets are cached for a year, and `index.html` is never cached.

---

## Operations

- **Logs.** gunicorn writes access logs and application errors to stdout. Unhandled exceptions are logged with their stack trace server-side only.
- **Health.** `GET /health` answers 200 while the process runs and reports the running release (`{"status": "ok", "release": "<commit SHA>"}`; `dev` for local builds). `GET /health/ready` answers 200 only when the database is reachable, and 503 otherwise. The dashboard sends the same release in its `X-Release` header.
- **Restarts.** Compose services use `restart: unless-stopped`.
- **Backups.** Take them from Postgres, for example `docker compose exec db pg_dump -U patients patients > backup.sql`, or with your managed database's snapshots. Redis holds only disposable counters.

---

## Migrations

Alembic, via Flask-Migrate. Migrations live in `backend/migrations/`.

```bash
cd backend
poetry run flask db upgrade                    # apply all migrations
poetry run flask db downgrade                  # undo the last one
poetry run flask db migrate -m "describe it"   # generate one after changing a model
```

The initial migration creates the `patients` table and the Postgres enum types `blood_group` and `patient_status`. Its downgrade drops the enum types as well. Review every autogenerated migration before committing it.

---

## Tests and CI

| Suite | Command | Needs |
| --- | --- | --- |
| Backend: rule engine, API and security tests (89) | `cd backend && poetry run pytest` | `docker compose up -d db` |
| Frontend unit tests: store, CSV parser, datetime helpers (22) | `cd frontend && npm test` | nothing |
| End-to-end: 11 scenarios on desktop and mobile viewports | `cd frontend && npx playwright install chromium && npm run e2e` | API and dashboard running |

- **Backend.** The suite drops and rebuilds the schema of `patients_test` using the real migrations, so it also checks them. Security tests cover the 429 response and its headers, security headers, 413, the batch cap, field-length caps, CORS preflight and unknown origins, and that errors don't leak details.
- **End-to-end.** By default the tests target `ng serve` on :4200 with the API on :5000. Against the Docker stack, run `E2E_BASE_URL=http://localhost:8081 npm run e2e`. Tests create their own patients.
- **CI/CD.** `.github/workflows/ci.yml` runs on every push to `main`, on every pull request, and on demand:
  1. Workflow lint: actionlint, plus shellcheck on the deploy script.
  2. Backend tests against a Postgres service.
  3. Frontend unit tests, a production build and `npm audit`.
  4. Playwright against the full Docker Compose stack.
  5. On `main` only: build the images, push them to GHCR, deploy to Render and run the smoke tests (see [Free hosting](#free-hosting-render--neon--upstash)).

  Dependabot proposes weekly updates for pip, npm, Docker images and Actions. Third-party Docker actions are pinned to commit SHAs.

---

## API

Swagger UI is at `/docs`; the raw spec is at `/swagger.json`.

| Method | Endpoint | Success | Errors |
| --- | --- | --- | --- |
| GET | `/patients` | 200, JSON array ordered by id | 429 |
| GET | `/patients?search=&page=&per_page=` | 200, `{items, total, page, per_page}` *(optional extension)* | 400 bad paging params, 429 |
| POST | `/patients` | 201, the patient | 400, 413, 429 |
| GET | `/patients/<id>` | 200 | 404, 429 |
| PUT | `/patients/<id>` | 200, full replace of the five input fields | 400, 404, 413, 429 |
| DELETE | `/patients/<id>` | 204 | 404, 429 |
| POST | `/patients/upsert-batch` | 200, `{success, failed}` even when items fail | 400 not a list or over 500 items, 413, 429 |
| GET | `/health`, `/health/ready` | 200 | 503 when the database is unreachable |

Errors are JSON: `{"message": "..."}`. A 400 also carries `errors` keyed by field, for example `{"message": "Validation failed", "errors": {"age": "Input should be a valid integer"}}`.

**Status rules** live in `evaluate_patient_status` (`backend/app/services/status_rules.py`). They are checked in order, and the first match wins:

1. Age below 0 or above 120: **Failed**
2. Name contains a digit or is shorter than 2 characters: **Failed**
3. `check_datetime` is in the future (UTC): **Failed**
4. Notes contain "urgent" (any case): **Checked**
5. Anything else: **Pending**

The server ignores any client-sent `status` and recomputes it on every create, update and batch upsert. A patient whose values break a rule is **stored** as Failed, not rejected.

**Validation (400, nothing stored)** is separate from the rules:

- Wrong types: `age` must be a JSON integer, so `"42"`, `42.0` and `true` are rejected; `name` and `notes` must be strings.
- Missing `name`, `age` or `check_datetime`.
- An unparseable datetime.
- A blood group other than the eight exact strings.
- An `id` in the body of `POST /patients`.
- `name` over 200 characters or `notes` over 5000.

Datetimes are ISO 8601. Without an offset they are taken as UTC; with one, they are converted to UTC. All datetimes are stored and returned as naive UTC, for example `2026-11-10T09:30:00`.

### Where Swagger and the task's contract differ

- **Paged response.** Swagger 2.0 allows only one response schema per status code. `GET /patients` declares the plain `Patient[]` array, and its description spells out the envelope returned when `search`, `page` or `per_page` is present. Without those parameters the response is exactly the array the task specifies.
- **Nullable fields.** Swagger 2.0 has no `nullable` keyword, so `notes` and `blood_group` are documented as optional with "Nullable" in their description, and `null` appears in `blood_group`'s enum.

---

## Frontend

### Design

An enterprise app shell: a petrol-blue sidebar for navigation (an off-canvas panel on phones) and a sticky top bar with the page name, the live status summary and a light/dark theme switch.

- **Tokens.** Petrol `#0F3B47` for the sidebar, clinical teal `#0D7C86` for actions, a cool mist `#F3F6F7` canvas, and three status colours (amber Pending, green Checked, red Failed), each with a tinted background. Dark mode has its own tuned palette, not an inversion.
- **Type.** IBM Plex Sans, self-hosted, with tabular figures wherever numbers line up.
- **Status mix.** The list page opens with one segmented bar showing how all patients split across the three statuses. It is the one bold element; everything else stays quiet.
- **Records.** A dense table with initials avatars and status pills, or a card grid; a toolbar with search and a layout switch; "Showing 6–10 of 34" with pagination; skeleton rows while loading; and empty and error states that say what to do next.
- **Forms.** Grouped into "Patient" and "Check" sections. Blood group is a row of selectable chips. Errors appear inline, with the server's message.
- **Import.** A drop zone or paste box, with results split into saved and failed rows and a reason for every failure.
- **Accessibility.** Skip link, visible focus rings, labelled controls, `aria-live` toasts and results, and reduced-motion support. Layouts adapt from 360 px phones to wide desktops.

### Behaviour

- **Pages.**
  - `/patients`: list.
  - `/patients/:id`: detail.
  - `/patients/new` and `/patients/:id/edit`: Reactive Form.
  - `/patients/import`: batch import.
  - Any unknown URL shows a not-found page.
- **URL state.** Search and page live in the query string (`/patients?search=jane&page=2`). **Back to patients** restores them. The table/card choice and the theme are saved in `localStorage`.
- **Status is read-only.** The form has no status field. After saving, a toast shows the status the server computed, for example "Saved — status: Failed".
- **Light client-side validation.** The form checks only what the API requires: `age` must be a whole number and `check_datetime` must be set. An age of 150 is accepted and comes back Failed. `name` has no "required" check, because the API accepts `""`.
- **Time zones.** The form takes the check time in local time and sends UTC (`Z`). Times are shown in local time; hover over one to see the stored UTC value.

### Shared state: why signals, not a BehaviorSubject

The top bar's status summary (`layout/status-summary.ts`) and the pages that change patients have no parent–child link, and no data passes between them through `@Input`/`@Output`. Both use one root-provided store, `core/state/patient.store.ts`:

- The store loads every patient once (plain `GET /patients`) into a `signal`. The summary and the list page's status mix are `computed()` over it.
- Every create, edit, delete and import goes through store methods. These call the typed `PatientService` and then patch the list from the API's response. Counts update immediately, with no reload and no polling.
- The list page fetches its page from the server (the paging extension) and re-fetches when the store's `version` signal changes.

I chose signals because templates read them synchronously with nothing to unsubscribe, `computed` values are memoised, and Angular 22's default zoneless change detection is driven by signals. RxJS stays where it fits better: HTTP, the debounced search, and switching to the latest query.

---

## Assumptions, extras and omissions

### Assumptions

- Status reflects the moment of saving. A future-dated patient stays Failed until edited; stored statuses are not recomputed as time passes.
- `PUT` and batch items with an `id` are full replaces. Omitted `notes` and `blood_group` become `null`.
- Batch upsert:
  - Items are processed in order, each in its own savepoint.
  - If two items share an `id`, the last one wins.
  - A non-object item fails with a reason.
  - `"id": null` creates a new patient.
  - An unknown `id` fails with "not found", even when other fields are also invalid.
- Input is never trimmed or coerced. `"  "` is a name of length 2.
- `age` must fit a 32-bit integer. Larger values are invalid input, not a rule failure.
- Empty notes in the form are sent as `null`.
- Search is a case-insensitive substring match on name or notes. Page size defaults to 5 (maximum 100). A page past the end returns no items with the real total, and the dashboard jumps to the last page.

### Added beyond the spec

- Server-side search and paging, used by the dashboard.
- Batch import screen: JSON or CSV, pasted, picked or dropped, with per-row results.
- Security hardening: rate limiting on Redis, security headers, a nonce-based CSP, body, batch and field-size limits, safe error responses, health probes, and hardened containers.
- Enterprise UI: design system, light and dark themes, and an accessible responsive shell.
- Tests at three levels, plus CI and Dependabot.
- Strict TypeScript and strict templates, with extended diagnostics treated as errors. No `any`.

### Deliberately left out

- **Live deployment.** It needs the owner's hosting accounts; see [Deployment](#deployment).
- **Authentication, audit history and soft delete.** These are not in the task's contract. They are listed under [Known gaps](#known-gaps-fix-before-storing-real-patient-data), because real patient data needs them.
- **Sorting and filtering by status.** Not requested.

### Planning artifacts

`.scratch/patient-management/map.md` records the decisions made before coding. `.scratch/patient-management/spec.md` holds the spec built from them: user stories and implementation and testing decisions. `GLOSSARY.md` defines the domain terms.
