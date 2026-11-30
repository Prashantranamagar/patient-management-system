# Patient Management System

A Flask REST API (`/backend`) and an Angular dashboard (`/frontend`) for recording patient checks. The server computes every patient's **status** (Pending, Checked or Failed) with an ordered set of rules. The dashboard lists, searches, views, creates, edits, deletes and bulk-imports patients only through the API.

| Part | Stack |
| --- | --- |
| Backend | Python 3.12+, Flask, Flask-RESTX (Swagger), SQLAlchemy 2, Alembic via Flask-Migrate, Pydantic v2, PostgreSQL, Poetry, gunicorn |
| Frontend | Angular 22 (standalone components, signals, strict TypeScript), Bootstrap 5, ng-bootstrap, Vitest, Playwright |

```
.
├── backend/              Flask API: app/{models,services,resources}, migrations/, tests/
├── frontend/             Angular app: src/app/{core,layout,features,pages}, e2e/
├── docker/               Postgres init script (creates the test database)
├── docker-compose.yml    Postgres + API + dashboard
├── GLOSSARY.md           Domain vocabulary
└── .scratch/             Planning: decision map and spec
```

---

## Quick start with Docker (reviewer path)

You need Docker with the Compose plugin. Nothing else.

```bash
docker compose up --build
```

| What | URL |
| --- | --- |
| Dashboard | http://localhost:8081 |
| API | http://localhost:5000/patients |
| Swagger UI | http://localhost:5000/docs |
| Postgres | `localhost:5433`, user/password/database `patients` |

The API container applies the migrations (`flask db upgrade`) before it starts, so the database is ready on first run. Stop with `docker compose down`. Add `-v` to also delete the database volume.

> Port 8081 is used for the dashboard, not 8080, to avoid a common clash. To change a host port, edit `docker-compose.yml`. If you move the dashboard, also update `CORS_ORIGINS` on the `api` service. If you move the API, also update the `API_BASE_URL` build argument on the `web` service.

### Building and running each image on its own

```bash
docker network create patients-net
docker run -d --name patients-db --network patients-net \
  -e POSTGRES_USER=patients -e POSTGRES_PASSWORD=patients -e POSTGRES_DB=patients postgres:17-alpine

docker build -t patient-api ./backend
docker run --rm -p 5000:5000 --network patients-net \
  -e DATABASE_URL=postgresql+psycopg://patients:patients@patients-db:5432/patients \
  -e CORS_ORIGINS=http://localhost:8081 \
  patient-api

docker build -t patient-dashboard --build-arg API_BASE_URL=http://localhost:5000 ./frontend
docker run --rm -p 8081:80 patient-dashboard
```

---

## Local development

### Backend

Requires Python 3.12–3.14 and [Poetry](https://python-poetry.org/docs/#installation) 2.x.

```bash
docker compose up -d db              # Postgres on localhost:5433 (also creates patients_test)
cd backend
cp .env.example .env                 # optional: the defaults already match docker compose
poetry install
poetry run flask db upgrade          # apply migrations
poetry run flask run --port 5000     # http://localhost:5000/docs
```

### Frontend

Requires Node.js `^22.22.3`, `^24.15.0` or `>=26`.

```bash
cd frontend
npm ci
npm start                            # http://localhost:4200, talks to http://localhost:5000
```

### Environment variables

| Variable | Used by | Default | Purpose |
| --- | --- | --- | --- |
| `DATABASE_URL` | API | `postgresql+psycopg://patients:patients@localhost:5433/patients` | SQLAlchemy URL. Plain `postgres://` / `postgresql://` URLs (as most hosts issue) are switched to the psycopg 3 driver automatically. |
| `TEST_DATABASE_URL` | pytest | `postgresql+psycopg://patients:patients@localhost:5433/patients_test` | Database the test suite **wipes and rebuilds**. Never point it at real data. |
| `CORS_ORIGINS` | API | `http://localhost:4200` | Comma-separated browser origins allowed to call the API. |
| `PORT` | API and dashboard images | `5000` / `80` | Listening port inside the container (for hosts that assign one). |
| `WEB_CONCURRENCY` | API image | `2` | gunicorn worker processes. |
| `API_BASE_URL` | dashboard **build argument** | `http://localhost:5000` | API URL the browser calls. It is written into `src/environments/environment.ts` at build time. |

The dashboard reads the API base URL only from `src/environments/environment*.ts`. `ng serve` uses `environment.development.ts` and production builds use `environment.ts`.

---

## Migrations

Alembic is set up through Flask-Migrate. Migrations are in `backend/migrations/`.

```bash
cd backend
poetry run flask db upgrade                    # apply all migrations
poetry run flask db downgrade                  # undo the last migration
poetry run flask db migrate -m "describe it"   # generate a migration after changing a model
```

The initial migration creates the `patients` table and the Postgres enum types `blood_group` and `patient_status`. Its downgrade drops the enum types as well.

---

## Tests

| Suite | Command | Needs |
| --- | --- | --- |
| Backend: rule engine unit tests + API integration tests (77) | `cd backend && poetry run pytest` | `docker compose up -d db` |
| Frontend: unit tests for the store, CSV parser and datetime helpers (22) | `cd frontend && npm test` | nothing |
| Frontend: Playwright end-to-end, desktop and mobile viewports (20) | `cd frontend && npx playwright install chromium && npm run e2e` | the API and dashboard running |

- **Backend.** The suite drops and rebuilds the schema in `patients_test` using the real migrations, so it also checks the migrations. Each test starts from an empty table.
- **End-to-end.** By default the tests target `ng serve` on :4200, with the API on :5000. To target the Docker stack instead, run `E2E_BASE_URL=http://localhost:8081 npm run e2e`. The tests create their own patients and don't depend on existing data.

---

## API

All endpoints are documented in Swagger at `/docs`; the raw spec is at `/swagger.json`.

| Method | Endpoint | Success | Errors |
| --- | --- | --- | --- |
| GET | `/patients` | 200, JSON array ordered by id | |
| GET | `/patients?search=&page=&per_page=` | 200, `{items, total, page, per_page}` *(optional extension)* | 400 bad paging params |
| POST | `/patients` | 201, the patient | 400 |
| GET | `/patients/<id>` | 200 | 404 |
| PUT | `/patients/<id>` | 200, full replace of the five input fields | 400, 404 |
| DELETE | `/patients/<id>` | 204 | 404 |
| POST | `/patients/upsert-batch` | 200, `{success, failed}` even when items fail | 400 if the body is not a JSON list |

Errors are always JSON: `{"message": "..."}`. A 400 also has `errors`, keyed by field, for example `{"message": "Validation failed", "errors": {"age": "Input should be a valid integer"}}`.

**Status rules** live in `evaluate_patient_status`, in `backend/app/services/status_rules.py`. They are checked in order and the first match wins:

1. Age below 0 or above 120: **Failed**
2. Name contains a digit or is shorter than 2 characters: **Failed**
3. `check_datetime` is in the future (UTC): **Failed**
4. Notes contain "urgent" (any case): **Checked**
5. Anything else: **Pending**

The server ignores any `status` a client sends and always recomputes it on create, update and batch upsert. A patient whose values break a rule is **stored** with status Failed; it is not rejected.

**Validation (400, nothing stored)** is kept separate from the status rules. These cases are rejected:

- Wrong types. `age` must be a JSON integer, so `"42"`, `42.0` and `true` are all rejected. `name` and `notes` must be strings.
- A missing `name`, `age` or `check_datetime`.
- An unparseable datetime.
- A blood group other than the eight exact strings.
- An `id` in the body of `POST /patients`.

Datetimes are ISO 8601. A value without an offset is taken as UTC, and a value with an offset is converted to UTC. All datetimes are stored and returned as naive UTC, for example `2026-11-10T09:30:00`.

### Where Swagger and the task's contract differ

- **Paged response.** Swagger 2.0 can declare only one response schema per status code. `GET /patients` declares the plain `Patient[]` array, and the endpoint description spells out the paged envelope that is returned when `search`, `page` or `per_page` is given. Without those parameters the response is exactly the array the task specifies.
- **Nullable fields.** Swagger 2.0 has no `nullable` keyword. `notes` and `blood_group` are therefore documented as optional fields with "Nullable" in their description, and `null` is included in `blood_group`'s enum.

---

## Frontend notes

- **Pages:**
  - `/patients`: list with search, paging, and a table/card toggle.
  - `/patients/:id`: detail page.
  - `/patients/new` and `/patients/:id/edit`: Reactive Form.
  - `/patients/import`: batch import.
  - Any unknown URL shows a not-found page.
- **URL state.** The list's search text and page are kept in the URL, for example `/patients?search=jane&page=2`. **Back to list** on the detail page returns to the same search and page. The table/card choice is saved in `localStorage`.
- **Status is read-only.** The form has no status field. After a save, a toast shows the status the server computed, for example "Saved — status: Failed".
- **Light client-side validation.** The form checks only what the API requires: `age` must be a whole number and `check_datetime` must be set. It doesn't re-implement the rule engine, so an age of 150 is accepted and comes back Failed. `name` has no "required" check either, because the API accepts `""` and stores it as Failed.
- **Errors.** The API's error message is shown to the user, and 400 field errors are attached to the matching form fields. The list and detail pages have loading states and error states with **Retry**.
- **Time zones.** The form takes the check time in the user's local time and sends it as UTC with a `Z` suffix. The dashboard shows API times converted to local time; hover over a time to see the stored UTC value.

### Shared state: why signals, not a BehaviorSubject

The navigation bar's status summary (`layout/status-summary.ts`) and the pages that change patients have no parent–child link, and no data passes between them through `@Input`/`@Output`. Both use one root-provided store, `core/state/patient.store.ts`:

- The store loads every patient once (plain `GET /patients`) into a `signal`. The summary is a `computed()` count over that list.
- Every create, edit, delete and import goes through store methods. These call the typed `PatientService` and then update the list from the API's response: a new patient is added, an edited one is replaced, a deleted one is removed. The summary updates at once, with no page reload and no polling.
- The list page fetches its page from the server (the paging extension). It re-fetches when the store's `version` signal changes, so a delete or import elsewhere also refreshes the visible page.

I chose signals over an RxJS `BehaviorSubject` for these reasons:

- Templates read the value synchronously, with no `async` pipe and no subscription to tear down.
- Derived state (`computed`) is memoised and recalculated only when its inputs change.
- Angular's zoneless change detection, the default in Angular 22, is driven by signals.

RxJS is still used where it fits better: for HTTP and for timing-based streams such as the debounced search and switching to the latest query.

---

## Assumptions

- The status depends on the moment the patient is saved. A future-dated patient stays Failed until someone edits it; stored statuses are not recomputed as time passes.
- `PUT` and batch items that carry an `id` are full replaces. Omitted `notes` and `blood_group` become `null`.
- Batch upsert:
  - Items are processed in order, and each one runs in its own database savepoint.
  - If two items carry the same `id`, the last one wins.
  - An item that is not an object fails with a reason.
  - An item with `"id": null` is treated as having no id, so it creates a new patient.
  - If an `id` is unknown, the item fails with "not found", even when other fields are also invalid.
- Input is never trimmed or coerced. `"  "` is a name of length 2.
- `age` must fit the 32-bit integer column. Larger values are treated as invalid input (400), not as a status-rule failure.
- In the form, empty notes are sent as `null`.
- Search is a case-insensitive substring match on name or notes. `%` and `_` are matched literally. The default page size is 5 and the maximum is 100. A page past the end returns no items with the real total, and the dashboard then jumps to the last page.

## Added beyond the spec

- Server-side search and paging (`GET /patients?search=&page=&per_page=`). The dashboard's list page uses it.
- A batch import screen that accepts pasted text or a file, in JSON or CSV, with a built-in CSV example. It lists saved rows and failed rows, each failure with its reason.
- Tests at three levels:
  - Backend: rule engine unit tests and API integration tests against real Postgres.
  - Frontend: unit tests.
  - End-to-end: Playwright on desktop and mobile viewports.
- Strict TypeScript and strict templates, with extended diagnostics treated as errors. The code uses no `any`.
- Lazy-loaded routes, a not-found route, and accessible labels for the toggle, pagination and modal.
- Container hardening:
  - The API image runs as a non-root user.
  - Migrations run on container start.
  - gunicorn uses threaded workers, because browsers keep idle connections open and those block plain sync workers.
  - nginx falls back to `index.html` for client-side routes.
- The app is ready to deploy: `DATABASE_URL`, `CORS_ORIGINS`, `PORT` and `API_BASE_URL` all come from the environment.

## Deliberately left out

- **Live deployment.** It needs the owner's hosting accounts. The configuration is ready for it:
  - **API:** deploy `backend/` as a Docker web service, for example on Render or Fly.io, with a hosted Postgres `DATABASE_URL`. Set `CORS_ORIGINS` to the dashboard's URL.
  - **Dashboard:** build the Docker image with `API_BASE_URL=<api url>`, or build statically (`npm ci && npx ng build` after setting `apiBaseUrl` in `environment.ts`) and host `dist/frontend/browser` on Netlify or Vercel. If you host statically, add an SPA fallback rewrite to `index.html`.
- Authentication and authorization, soft delete and audit history: the task doesn't ask for them.
- Sorting and filtering by status: not requested, and the list stays simple without them.

## Planning artifacts

`.scratch/patient-management/map.md` records the decisions settled before coding. `.scratch/patient-management/spec.md` is the spec built from them, with user stories, implementation and testing decisions. `GLOSSARY.md` defines the domain terms.
