# Spec: Free production deployment with a GitHub Actions pipeline

Status: done. Live at https://patient-intake-web-main.onrender.com (API https://patient-intake-api-main.onrender.com)

Related: [plan.md](./plan.md) · [/README.md](../../README.md) "Deployment" · [/GLOSSARY.md](../../GLOSSARY.md)

## Problem Statement

The Patient Intake system (Flask API + Angular dashboard) runs well locally in Docker, but nobody outside the developer's machine can use it. Reviewers want a live link. Today, shipping a change means building and deploying by hand, with no guarantee that what was tested is what goes live, and no quick way to roll back a bad release. The budget for hosting is zero.

## Solution

Host everything on free tiers and let GitHub Actions ship every change that passes CI on `main`:

- **API** and **dashboard** run as two Docker web services on **Render** (free instances).
- **PostgreSQL** runs on **Neon** (free plan; does not expire).
- **Redis** for shared rate-limit counters runs on **Upstash** (free plan).
- After CI passes on `main`, the pipeline builds both images once, pushes them to **GitHub Container Registry (GHCR)** as private images tagged with the commit SHA, then tells Render to deploy exactly those images through **deploy hooks**: API first, then dashboard. It finishes with smoke tests against the live URLs.
- A manual "deploy" run redeploys any earlier SHA, which is the rollback path.

From the user's point of view: merge to `main`, wait for green checks, and the live dashboard shows the change a few minutes later. Free instances sleep after 15 minutes without traffic, so the first visit after a quiet spell takes up to about a minute.

## User Stories

1. As a reviewer, I want a public dashboard URL, so that I can try the app without installing anything.
2. As a reviewer, I want a public Swagger URL, so that I can explore the API contract live.
3. As a developer, I want every push to `main` that passes CI to deploy automatically, so that the live app always matches `main`.
4. As a developer, I want a failed test to block deployment, so that broken code never reaches the live app.
5. As a developer, I want the deployed images to be the exact images the pipeline built from that commit, so that what was tested is what runs.
6. As a developer, I want images tagged with the commit SHA, so that I can tell which commit is live.
7. As a developer, I want to redeploy any earlier SHA from the Actions tab, so that I can roll back a bad release in minutes.
8. As a developer, I want the API deployed and healthy before the dashboard is deployed, so that a new dashboard never talks to an old or migrating API.
9. As a developer, I want database migrations to run as part of the API deploy, so that the schema always matches the code.
10. As a developer, I want the pipeline to fail if the live API or dashboard is unhealthy after deploy, so that I notice broken releases immediately.
11. As a developer, I want the pipeline to wait for a sleeping free instance to wake, so that cold starts do not look like failures.
12. As a developer, I want deploy secrets stored only in GitHub and Render, so that nothing secret lives in the repository.
13. As a developer, I want deploys to require nothing but a merge, so that shipping is routine.
14. As a developer, I want an optional approval step on the production environment, so that I can gate releases if I choose.
15. As a developer, I want only one deploy running at a time, so that two releases never race.
16. As an operator, I want the database to persist beyond 30 days, so that data does not vanish with a free-tier expiry.
17. As an operator, I want rate limits shared across restarts and instances via Redis, so that limits stay meaningful in production.
18. As an operator, I want rate limits to keep working (per process) if Redis is unavailable or over quota, so that the API stays up.
19. As an operator, I want CORS to allow only the live dashboard origin, so that other sites cannot call the API from a browser.
20. As an operator, I want HSTS on the API and HTTPS everywhere, so that traffic cannot be downgraded.
21. As an operator, I want the client's real IP used for rate limiting behind Render's proxy, so that all users do not share one limit.
22. As an operator, I want the dashboard's strict CSP to allow calls to the live API origin only, so that the security posture matches local Docker.
23. As an operator, I want the API to fit in 512 MB RAM, so that the free instance does not run out of memory.
24. As a developer, I want a README guide that takes me from zero accounts to a live app, so that setup is repeatable.
25. As a developer, I want the README to say plainly what free tiers cost me (sleeping instances, quotas), so that nobody is surprised.
26. As a developer, I want images private in GHCR, so that built code is not publicly downloadable.

## Implementation Decisions

### Hosting topology (decided)

| Component | Host | Plan | Notes |
| --- | --- | --- | --- |
| API | Render web service, image-backed | Free | 512 MB RAM, 0.1 CPU, sleeps after 15 min idle; 750 instance-hours per workspace per month shared by both services |
| Dashboard | Render web service, image-backed | Free | nginx container keeps the per-request CSP nonce |
| PostgreSQL | Neon | Free | 1 GB per project; scales to zero after 5 min; does not expire |
| Redis | Upstash | Free | 256 MB, 500K commands per month, TLS (`rediss://`) |
| Images | GHCR | Free | Private; Render pulls with a registry credential |

Rejected: Render's own free Postgres (deleted after 30 days plus a 14-day grace period); a static dashboard on Cloudflare Pages (it would need `style-src 'unsafe-inline'` because static hosts cannot inject a per-request nonce).

### Pipeline shape (decided)

- **Deploy lives in the existing CI workflow** as a final job that `needs` the backend, frontend and e2e jobs and runs only for `push` events on `refs/heads/main`. This avoids `workflow_run` and the risk of running privileged secrets in the context of untrusted code.
- **Manual runs** via `workflow_dispatch` with one optional input, `sha`. When set, the pipeline skips building and redeploys the existing images for that SHA (rollback). The input is validated against `^[0-9a-f]{7,40}$` before use, and only ever passed through an environment variable, never interpolated into a shell command.
- **GitHub Environment `production`** holds the deploy secrets and variables. Reviewers can be required on it (optional, owner's choice).
- **Concurrency group** `deploy-production`, with `cancel-in-progress: false`, so a running deploy finishes before the next starts.
- **Least privilege:** the workflow defaults to `contents: read`; only the deploy job adds `packages: write`.

### Build

- Both images are built once per commit with Docker Buildx for `linux/amd64` (Render requirement), using the GitHub Actions cache.
- Image names: `ghcr.io/<owner-lowercase>/patient-intake-api` and `ghcr.io/<owner-lowercase>/patient-intake-web`. The owner is the GitHub account `prashantranamagar`, which this project uses for all commits, CI/CD and images. Tags: the full commit SHA and `main`. The owner name is lower-cased in a step, since GHCR rejects upper case.
- The dashboard image takes the build arg `API_BASE_URL` from the environment variable `API_PUBLIC_URL`. The same value becomes the image's default `CSP_CONNECT_SRC`.

### Deploy sequence

1. Call the **API** deploy hook with `imgURL` set to the SHA-tagged API image (URL-encoded, appended with `&imgURL=` because the hook URL already carries `?key=`).
2. Poll `API_PUBLIC_URL/health/ready` until it returns 200, then require the response to come from the new release. Render reports deploy status in its dashboard, but a hook call does not wait, so the pipeline polls. Timeout about 10 minutes, to cover image pull, a cold start and migrations.
3. Call the **dashboard** deploy hook with the SHA-tagged web image.
4. Poll `WEB_PUBLIC_URL/` until it returns 200 (same timeout).
5. **Smoke tests:** the dashboard response carries a `Content-Security-Policy` header with a `nonce-`; `/health/ready` is 200; `GET /patients` returns 200 with `X-RateLimit-Limit` and `Cache-Control: no-store`; a CORS request from `WEB_PUBLIC_URL` is granted.

**Release identity.** To know that `/health/ready` is answered by the new release and not the old one, the API reports the deployed version. Add a `RELEASE` environment value, baked into the image as a build arg (the commit SHA), and return it from `GET /health` as `{"status": "ok", "release": "<sha>"}`. The pipeline waits until the release matches. This is the only application code change in this spec.

### Configuration on Render (set once by hand, documented)

API service:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Neon connection string (direct, not pooled, so migrations run on a normal session; includes `sslmode=require`) |
| `RATELIMIT_STORAGE_URI` | Upstash `rediss://default:<password>@<host>:6379` |
| `CORS_ORIGINS` | `https://<web-service>.onrender.com` |
| `TRUSTED_PROXY_COUNT` | Number of proxies Render places in front of the service (to verify during implementation; expected 1) |
| `HSTS_ENABLED` | `true` |
| `WEB_CONCURRENCY` | `1` (one worker with 4 threads fits 512 MB) |
| `PORT` | Set by Render; the entrypoint already honours it |

- Health check path: `/health/ready` for the API, `/` for the dashboard.
- Dashboard service: no secrets. `PORT` is set by Render, and nginx already listens on `${PORT}`.
- Both services are image-backed, with auto-deploy off; deploys happen only through hooks.
- Registry credential: a GitHub classic personal access token with only `read:packages`, stored in Render as a registry credential for `ghcr.io`.

### GitHub configuration (set once by hand, documented)

| Kind | Name | Value |
| --- | --- | --- |
| Environment secret | `RENDER_API_DEPLOY_HOOK` | API deploy hook URL |
| Environment secret | `RENDER_WEB_DEPLOY_HOOK` | Dashboard deploy hook URL |
| Environment variable | `API_PUBLIC_URL` | `https://<api-service>.onrender.com` |
| Environment variable | `WEB_PUBLIC_URL` | `https://<web-service>.onrender.com` |

Pushing to GHCR uses the built-in `GITHUB_TOKEN` (`packages: write`); no extra token is needed for the push.

### Small compatibility points (verify, change only if needed)

- `normalize_database_url` keeps query parameters, so Neon's `sslmode=require` and `channel_binding=require` pass through to psycopg.
- Flask-Limiter's storage layer accepts `rediss://` for TLS. Confirm against Upstash during implementation.
- `pool_pre_ping` already covers Neon's scale-to-zero reconnects.
- Upstash over quota → Redis errors → the API's in-memory fallback takes over (already configured).

### Documentation

The README "Deployment" section gains a "Free hosting (Render + Neon + Upstash)" guide:

1. Accounts.
2. Creating the Neon database and the Upstash database.
3. Creating the two Render services from images, with the registry credential.
4. Environment variables.
5. Deploy hooks.
6. GitHub environment secrets and variables.
7. First deploy.
8. Rollback.
9. Free-tier limits and their effects.

## Testing Decisions

- A good pipeline test exercises observable behaviour (the live URLs answer correctly), not the YAML's internals.
- **Static checks:** run `actionlint` on the workflow, locally and as a CI step, to catch syntax, expression and shell errors before anything runs.
- **Built-in smoke tests** (see Deploy sequence) run on every deploy and fail the job on any mismatch.
- **Release check:** a backend test asserts that `GET /health` returns the configured `RELEASE`, defaulting to `"dev"`. This extends the existing health tests in the backend suite.
- **First-deploy acceptance:** run the existing Playwright suite once against the live dashboard with `E2E_BASE_URL=https://<web>.onrender.com`. It isn't part of every deploy, because the e2e tests write data and free-tier cold starts make them slow.
- **Rollback drill:** after the first two deploys, run `workflow_dispatch` with the first SHA and confirm `/health` reports that SHA.
- Prior art: the existing `ci.yml` jobs, and the e2e job that already brings up the stack and runs Playwright.

## Out of Scope

- Paid plans, custom domains and DNS.
- A staging environment and per-pull-request preview deploys.
- Database backups beyond Neon's free-plan defaults.
- Authentication (still listed under README "Known gaps").
- Keeping instances awake with external pingers. They would burn the shared 750 free hours, and Render discourages it.
- Infrastructure-as-code for Render (`render.yaml` Blueprint) and for Neon and Upstash. Setup is a documented one-time manual checklist.

## Further Notes

- Free tiers change often. The figures above come from Render's, Neon's and Upstash's own pages and from reviews dated 2026, checked on 2026-12-01. Re-check them before relying on exact numbers.
- Render's docs advise against free instances for production. This setup is a live demo for reviewers, not a home for real patient data.
- Settled on 2026-12-01: Flask-Limiter's storage reaches Upstash with `rediss://` (TLS; moving-window limits work), and plain `redis://` is refused. Neon accepts both the pooled and the direct host with `sslmode=require&channel_binding=require` (PostgreSQL 18.7, region us-east-2, so Render services go in Ohio).
- Settled on 2026-12-01 (live probe): Render has a varying number of proxy hops (it sits behind Cloudflare), so `TRUSTED_PROXY_COUNT=1` scattered rate-limit counters across proxy addresses. Resolution: a new `CLIENT_IP_HEADER` setting, set to `CF-Connecting-IP` on Render, with `TRUSTED_PROXY_COUNT=0`.
- Settled on 2026-12-01 (first deploy): Render deploys the exact SHA-tagged GHCR image passed via `imgURL` on a private image (the dashboard reported the new `X-Release` within about 20 seconds).
- Open questions to settle during implementation:
  - Exact value of `TRUSTED_PROXY_COUNT` on Render.
  - Whether `imgURL` works with a private GHCR image as documented.
  - The Upstash TLS URL format accepted by Flask-Limiter.

Sources:
- [Render deploy hooks](https://render.com/docs/deploy-hooks)
- [Render: deploy a prebuilt image](https://render.com/docs/deploying-an-image)
- [Render free tier summary (2026)](https://whichdevtool.com/tools/render/)
- [Render pricing (2026)](https://expresstech.io/render-pricing/)
- [Is Render free? (2026)](https://justinmckelvey.com/blog/is-render-free)
- [Neon plans](https://neon.com/docs/introduction/plans)
- [Neon free plan limits FAQ](https://neon.com/faqs/free-plan-limits-and-quotas)
- [Neon changelog 2026-10-02](https://neon.com/docs/changelog/2026-10-02)
- [Upstash Redis pricing and limits](https://upstash.com/docs/redis/overall/pricing)
- [Upstash billing](https://upstash.com/docs/redis/overall/billing)
- [GitHub Packages with GitHub Actions](https://docs.github.com/en/packages/managing-github-packages-using-github-actions-workflows/publishing-and-installing-a-package-with-github-actions)
