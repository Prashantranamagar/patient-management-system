# Map: Patient Management System

Label: wayfinder:map

## Destination

A working, Dockerized monorepo (`/backend` Flask-RESTX API, `/frontend` Angular dashboard) that meets every required item of the interview task, plus the chosen bonus items, with a README a reviewer can follow end to end. Handoff doc: [spec.md](./spec.md).

## Notes

- Domain: clinical patient intake records with a server-owned status computed by a rule engine. Vocabulary in `/GLOSSARY.md`.
- Golden rule: the backend API contract (Part A) wins over any frontend convenience.
- **Override:** execution is carried into this map. After the spec is written, implementation proceeds slice by slice in the same effort.
- Interview style: ask design questions through the popup (AskUserQuestion) with options and a recommendation.
- Commits: Conventional Commits, one per slice, local only, no Claude attribution, no push without an explicit go-ahead.

## Decisions so far

Resolved in the charting grilling session (2026-11-30); detail lives in [spec.md](./spec.md) "Implementation Decisions".

- Process: light map, then `/to-spec`, then implement slice by slice.
- Repo: monorepo `/backend` + `/frontend`, local git, Conventional Commits.
- Database: Postgres via docker compose for runtime and for the pytest suite; `DATABASE_URL` env.
- Tooling: Poetry installed via pipx; Python `>=3.12,<3.15`; Docker image `python:3.12-slim`.
- Migrations: Flask-Migrate (Alembic) with committed `/backend/migrations`; container runs `flask db upgrade` on start.
- Validation: Pydantic v2 in the service layer, strict types (no coercion, no trimming); RESTX models document Swagger.
- Batch upsert: item with id is a full replace like PUT; items processed in order, each in its own savepoint.
- Server-side search/paging: `GET /patients` with any of `search`/`page`/`per_page` returns an envelope `{items,total,page,per_page}`; without params returns the plain array. Frontend list page uses the envelope.
- Shared state: Angular signals. `PatientStore` holds the full patient list (plain `GET /patients`) and patches it from mutation responses; nav summary is a `computed()` over it.
- Datetimes: UI works in the user's local time; the wire carries UTC (`Z`), API stores and returns naive UTC.
- API base URL: environment files; production value injected at Docker build via `API_BASE_URL` build arg; CORS origins from env.
- Batch import screen: JSON or CSV, pasted or picked from a file.
- Tests: pytest (rule engine unit + API integration on Postgres), Angular unit tests, Playwright e2e.
- Components: explicit loading/error/data signals and lifecycle hooks; no resource APIs.
- Deployment: deploy-ready config and README section only; live deploy later.

## Implementation log

- Backend: patient API, status rules engine, Pydantic validation, Flask-Migrate migration, 77 pytest tests on Postgres. Done.
- Backend Docker: multi-stage image, migrations on start, gunicorn gthread workers (sync workers stalled on browsers' idle preconnects). Done.
- Frontend: Angular 22 dashboard (signals store, list/detail/form/import, ng-bootstrap modal/toast/pagination). Done.
- Frontend tests: 22 Vitest unit tests, 20 Playwright e2e tests (desktop and mobile). Done.
- Frontend Docker + compose: nginx on host port 8081 (8080 clashed on the dev machine). Done.
- README. Done.
- Swagger 2.0 cannot declare the paged envelope beside the plain array; documented in the endpoint description and the README.

## Not yet specified

(empty: way to the destination is clear)

## Out of scope

- Live deployment to a public host: needs the user's accounts; config is prepared so it is a later, separate step.
- Authentication / authorization: not requested by the task.
