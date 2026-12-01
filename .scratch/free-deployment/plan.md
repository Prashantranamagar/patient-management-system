# Implementation plan: Free production deployment

Spec: [spec.md](./spec.md). Status: done. Live since 2026-12-01 (first deploy `7426826`). The rollback drill (2.7) and the live Playwright run (2.6) are optional follow-ups.

Each step is one commit (Conventional Commits). Steps marked **HITL** need the repository owner, because they involve creating accounts, signing in, or pasting secrets. Claude never handles those values.

## Account

This project uses the GitHub account **`prashantranamagar`** for everything:

- **Commits:** repo-local git identity `prashantranamagar <ranamagar.prashant@gmail.com>`. The machine's global identity is never used here.
- **Repository:** `github.com/prashantranamagar/<repo>`.
- **CI/CD:** GitHub Actions in that repository.
- **Images:** `ghcr.io/prashantranamagar/patient-intake-api` and `ghcr.io/prashantranamagar/patient-intake-web`.
- **Render registry credential:** a `read:packages` token created on that same account.

Before any push or `gh` command, confirm that `gh auth status` shows `prashantranamagar` as the active account. Run `gh auth login` / `gh auth switch` if it doesn't.

## Phase 0: Prerequisites (HITL, one time)

| # | Task | Output needed by later steps |
| --- | --- | --- |
| 0.1 | Signed in as `prashantranamagar`, create the GitHub repository and push `main`. | Repository name |
| 0.2 | Create a Neon project (region near Render's), database `patients`. Copy the **direct** connection string. | `DATABASE_URL` |
| 0.3 | Create an Upstash Redis database (TLS on). Copy the `rediss://` URL. | `RATELIMIT_STORAGE_URI` |
| 0.4 | On the `prashantranamagar` account, create a classic personal access token with only `read:packages`. | Render registry credential |

## Phase 1: Code and pipeline (Claude)

### Step 1: Release identity in the API
- Add a `RELEASE` setting (default `"dev"`), read from the environment.
- `GET /health` returns `{"status": "ok", "release": RELEASE}`. Keep `/health/ready` unchanged.
- Backend Dockerfile: `ARG RELEASE=dev` → `ENV RELEASE=$RELEASE`.
- Test: `/health` returns the configured release.
- Commit: `feat(backend): report release version on health endpoint`.

### Step 2: Deploy job in CI
In `.github/workflows/ci.yml`:
- Add a `workflow_dispatch` trigger with an optional `sha` input.
- Add a `deploy` job:
  - `needs: [backend, frontend, e2e]`. Runs when `github.event_name == 'push' && github.ref == 'refs/heads/main'`, or on `workflow_dispatch` from `main`. A manual run with `sha` set is a rollback: the test jobs still run on the current `main`, but the deploy job skips building and redeploys the existing `<sha>` images.
  - `environment: production`, `concurrency: deploy-production` (no cancel), `permissions: contents: read, packages: write`.
  - Steps:
    1. Resolve and validate the SHA: input or `github.sha`, checked against `^[0-9a-f]{7,40}$`. Resolve a short SHA to the full one with `git rev-parse`.
    2. Compute the lower-case image names.
    3. When building (not a rollback): log in to GHCR with `GITHUB_TOKEN`, then use `docker/build-push-action` for the API (build arg `RELEASE=<sha>`) and the web image (build arg `API_BASE_URL=${{ vars.API_PUBLIC_URL }}`), platform `linux/amd64`, tags `<sha>` and `main`, GitHub Actions cache.
    4. When rolling back: check that both `<sha>` images exist (`docker manifest inspect`). If not, fail with a clear message.
    5. Deploy the API: `curl -fsS -X POST "$HOOK&imgURL=$(urlencode image:sha)"`, with the hook taken from secret env only.
    6. Wait for the API: poll `/health` until `release == sha` and `/health/ready` is 200; 10-minute timeout, 10-second interval.
    7. Deploy the web image the same way, then wait for `/` to return 200.
    8. Smoke tests:
       - CSP header contains `nonce-`.
       - `GET /patients` → 200 with `X-RateLimit-Limit` and `Cache-Control: no-store`.
       - A CORS request from `WEB_PUBLIC_URL` is allowed.
    9. Write a job summary: SHA, image digests, live URLs, how to roll back.
- Every untrusted or secret value goes through `env:` and is quoted. No `${{ }}` inside `run:` except for safe values (`github.sha`, `vars.*`).
- Commit: `ci: build images to GHCR and deploy to Render after CI passes`.

### Step 3: Workflow linting
- Add an `actionlint` job (`rhysd/actionlint` via its Docker image or the download script, pinned to a version) to CI.
- Run it locally on the changed workflow and fix any findings.
- Commit: `ci: lint workflows with actionlint`.

### Step 4: Pin third-party actions
- Pin `docker/*` actions to full commit SHAs, with a version comment. Dependabot already updates Actions.
- Commit: `ci: pin deployment actions to commit SHAs`.

### Step 5: README "Free hosting" guide
- New subsection under **Deployment**: free-tier topology, effects (sleeping instances, 750 shared hours, 1 GB database, 500K Redis commands per month), then a step-by-step setup:
  1. Neon.
  2. Upstash.
  3. GHCR token.
  4. Render API service: image `ghcr.io/<owner>/patient-intake-api:main`, credential, environment variables, health check, auto-deploy off.
  5. Render web service.
  6. Deploy hooks.
  7. GitHub `production` environment: secrets and variables, optional reviewers.
  8. First deploy.
  9. Verify.
  10. Roll back.
- Add the live URLs placeholder section at the top of the README.
- Commit: `docs: add free deployment guide for Render, Neon and Upstash`.

## Phase 2: First deploy (HITL with Claude guiding)

| # | Task |
| --- | --- |
| 2.1 | Push steps 1–5. CI builds and pushes the images; deploy fails at the hook step because the hooks are not set yet. Expected: it proves the build and push work. |
| 2.2 | Create the two Render web services from `…:main` images with the registry credential and the environment variables from the spec. Turn off auto-deploy. |
| 2.3 | Copy both deploy hooks and set the GitHub `production` secrets and variables. |
| 2.4 | Re-run the deploy job (or push again). Watch it to green. |
| 2.5 | Settle the open questions: confirm `TRUSTED_PROXY_COUNT` by checking that rate-limit headers differ per client; confirm that `imgURL` pins the SHA; confirm Flask-Limiter reaches Upstash, so counters persist across an API restart. |
| 2.6 | Run the Playwright suite once against the live dashboard. |
| 2.7 | Rollback drill: dispatch with the previous SHA and confirm that `/health` reports it, then dispatch again with the latest SHA. |

## Phase 3: Wrap-up

- Fill in the live URLs in the README, and update the map and decision log in `.scratch`.
- Commit: `docs: add live deployment links`.

## Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| A cold start (sleep plus image pull plus migrations) exceeds the wait | 10-minute poll; the job summary explains a re-run |
| Neon scale-to-zero delays the first query | `pool_pre_ping`; readiness probe retries |
| The free 750 hours run out | Both services sleep when idle; no keep-alive pingers; README explains |
| Upstash quota exhausted | In-memory fallback in the API already configured |
| Deploy-hook URL leaks | Kept only in environment secrets, passed via `env:`, never echoed; rotate in Render if exposed |
| Live demo used for real patient data | README "Known gaps": no authentication; demo only |
| Free-tier terms change | Spec notes the date checked; README links the providers' pages |

## Estimated effort

- Phase 1: about 1 session.
- Phase 2: 30–60 minutes of the owner's time.
- Phase 3: minutes.
