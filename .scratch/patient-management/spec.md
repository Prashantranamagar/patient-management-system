# Spec: Patient Management System

Status: ready-for-agent

Map: [map.md](./map.md) · Glossary: [/GLOSSARY.md](../../GLOSSARY.md)

## Problem Statement

Clinic staff need one place to record patient checks, see each patient's status at a glance, and find patients quickly. Today the status of a check (is it pending, checked, or did something look wrong?) is judged by hand and inconsistently. Staff also receive patient data in bulk (spreadsheets, exports) and have no way to load it while seeing exactly which rows were rejected and why. Reviewers of this system need to run it locally with one Docker command and trust that the API, not the screen, decides what a patient's status is.

## Solution

A monorepo with two apps:

- A **Patient API** (Flask, Flask-RESTX, SQLAlchemy, Alembic, Poetry, Postgres) that stores patients, computes every patient's **status** with an ordered set of **status rules**, separates **invalid input** (rejected with HTTP 400, nothing stored) from **failed patients** (stored with status Failed), supports a **batch upsert** with per-item success or failure, offers optional server-side search and paging, and documents everything in Swagger.
- A **Patient dashboard** (Angular, Bootstrap, ng-bootstrap) that lists, searches, pages, views, creates, edits, deletes and bulk-imports patients only through the API, shows the server-computed status as a coloured badge, and keeps a live **status summary** in the top navigation bar.

Both apps ship with Dockerfiles and a docker compose file (Postgres, API, dashboard). The README walks a reviewer through setup, migrations, tests and Docker.

## User Stories

### Viewing patients

1. As a clinic staff member, I want to see all patients in a list, so that I know who has been checked.
2. As a staff member, I want the list to show each patient's name, age, check datetime, blood group and status, so that I can scan key facts without opening each one.
3. As a staff member, I want each status shown as a colour-coded badge (Pending, Checked, Failed), so that I can spot problems at a glance.
4. As a staff member, I want to switch between a table layout and a card layout, so that I can use whichever reads better on my device.
5. As a staff member, I want my chosen layout to persist after a page refresh, so that I don't have to switch it every time.
6. As a staff member, I want the list paginated at 5 patients per page, so that the screen stays readable.
7. As a staff member, I want to type in a search bar and see only patients whose name or notes match, so that I can find a patient fast.
8. As a staff member, I want search to ignore letter case, so that "jane" finds "Jane".
9. As a staff member, I want search to wait until I stop typing briefly, so that the list does not flicker or flood the API.
10. As a staff member, I want the search text and current page in the URL, so that a refresh or a shared link shows the same view.
11. As a staff member, I want a page number beyond the last page to land me on the last page, so that a stale link still shows patients.
12. As a staff member, I want to see a loading indicator while patients load, so that I know the app is working.
13. As a staff member, I want a clear error message with a Retry button when loading fails, so that I can recover without reloading the app.
14. As a staff member, I want an empty state when no patients match my search, so that I know the search worked but found nothing.
15. As a staff member on a phone, I want the list, cards, forms and navigation to fit my screen, so that I can work away from a desk.

### Patient detail

16. As a staff member, I want to click a patient and open its detail page, so that I can see everything about that patient.
17. As a staff member, I want the detail page to show every field, including created and updated times, so that I can see the full record and its history.
18. As a staff member, I want datetimes shown in a readable format in my local time, so that I don't have to convert from UTC in my head.
19. As a staff member, I want to see the UTC value on hover, so that I can match it with other systems.
20. As a staff member, I want a friendly "patient not found" page for an unknown id, so that a bad link does not look like a crash.
21. As a staff member, I want a Back to list button that returns me to the same search and page, so that I don't lose my place.

### Create and edit

22. As a staff member, I want a form to add a patient with name, age, notes, check datetime and blood group, so that I can record a new check.
23. As a staff member, I want the same form to edit an existing patient, so that I can correct a record.
24. As a staff member, I want blood group to be a dropdown limited to the eight allowed groups plus "none", so that I can't enter an invalid value.
25. As a staff member, I want to enter check datetime in my local time, so that I record the time as I experienced it.
26. As a staff member, I want the form to block submission only when a required field is missing or of the wrong type, so that I'm not stopped by rules that are the server's job.
27. As a staff member, I want to be able to save an age of 150, so that the server can record it and mark it Failed instead of me guessing the outcome.
28. As a staff member, I want no status field in the form, so that I can't override what the system decides.
29. As a staff member, I want a toast after saving that tells me the status the server computed (e.g. "Saved — status: Failed"), so that I immediately know the outcome.
30. As a staff member, I want server validation messages shown next to the right fields and as a message, so that I can fix exactly what was wrong.
31. As a staff member, I want the save button disabled while saving, so that I don't create duplicates by clicking twice.

### Delete

32. As a staff member, I want to delete a patient, so that I can remove a record entered by mistake.
33. As a staff member, I want a confirmation dialog before deleting, so that I don't delete by accident.
34. As a staff member, I want the list to refresh after a delete, so that the removed patient disappears.
35. As a staff member, I want a clear message if the patient was already deleted elsewhere (404), so that I understand why the delete failed.

### Status summary

36. As a staff member, I want the top navigation bar to show how many patients are Pending, Checked and Failed, so that I know the overall state of the clinic.
37. As a staff member, I want the summary to update the moment I create, edit or delete a patient anywhere in the app, so that it is never stale.
38. As a staff member, I want the summary to update without a page reload or background polling, so that it is fast and does not waste requests.

### Batch import

39. As a staff member, I want to paste a JSON array of patients and import it, so that I can load data from another system.
40. As a staff member, I want to paste or upload CSV with a header row, so that I can import from a spreadsheet.
41. As a staff member, I want rows with an id to update that patient and rows without one to create a new patient, so that one file can do both.
42. As a staff member, I want to see which rows succeeded and which failed, each failure with its reason, so that I can fix only the bad rows.
43. As a staff member, I want a row whose id does not exist to fail with "not found" rather than be created, so that typos don't create stray patients.
44. As a staff member, I want one bad row not to stop the rest, so that a single mistake does not block the whole import.
45. As a staff member, I want the status summary to reflect imported patients right after an import, so that the totals stay true.
46. As a staff member, I want a clear error if my pasted text is not valid JSON or CSV, so that I know the problem is the format, not the data.

### API consumer (frontend developer, integrator)

47. As an API consumer, I want `GET /patients` to return all patients as a JSON array ordered by id, so that I can rely on a stable order.
48. As an API consumer, I want `GET /patients?search=&page=&per_page=` to return a page envelope with items and total, so that I can page and search server-side.
49. As an API consumer, I want `POST /patients` to create a patient and return it with its computed status, so that I can show the result.
50. As an API consumer, I want `GET /patients/<id>` to return one patient or 404, so that I can show details or a not-found state.
51. As an API consumer, I want `PUT /patients/<id>` to fully replace the five patient input fields, so that the update semantics are predictable.
52. As an API consumer, I want `PUT` to ignore id, status and timestamps in the body, so that I can't corrupt server-owned fields.
53. As an API consumer, I want `DELETE /patients/<id>` to return 204, or 404 for an unknown id, so that I know the outcome.
54. As an API consumer, I want `POST /patients/upsert-batch` to always return 200 with success and failed lists for a JSON list, and 400 for anything else, so that partial success is explicit.
55. As an API consumer, I want every error to be JSON with a message, and 400s to carry field errors, so that I can show precise feedback.
56. As an API consumer, I want a client-supplied status always ignored and recomputed, so that the status can be trusted.
57. As an API consumer, I want a client-supplied id in a create request to be a 400, so that I can't choose ids.
58. As an API consumer, I want wrong types (e.g. age "abc", age true, age 42.0, name 123) rejected with 400, so that bad data never reaches the database.
59. As an API consumer, I want datetimes accepted in ISO 8601, with no-offset values treated as UTC and offset values converted to UTC, so that time handling is unambiguous.
60. As an API consumer, I want datetimes returned as naive UTC ISO strings, so that I can parse them consistently.
61. As an API consumer, I want blood group accepted and returned as exactly one of the eight strings, so that the value is never ambiguous.
62. As an API consumer, I want interactive Swagger UI with request and response schemas for every endpoint, so that I can build against it without reading code.
63. As an API consumer in a browser, I want CORS to allow the dashboard's local and deployed origins, so that the dashboard can call the API.

### Status rules

64. As a clinic lead, I want an age below 0 or above 120 to mark a patient Failed, so that impossible ages are flagged.
65. As a clinic lead, I want a name containing digits or shorter than 2 characters to mark a patient Failed, so that bad names are flagged.
66. As a clinic lead, I want a check datetime in the future to mark a patient Failed, so that impossible check times are flagged.
67. As a clinic lead, I want notes containing "urgent" in any case to mark a patient Checked, so that urgent follow-ups stand out.
68. As a clinic lead, I want all other patients marked Pending, so that they wait for review.
69. As a clinic lead, I want the rules checked in a fixed order with the first match winning, so that the outcome is predictable when several rules apply.
70. As a clinic lead, I want failed patients stored rather than rejected, so that nothing staff entered is lost.
71. As a clinic lead, I want the status recomputed on every create, edit and batch upsert, so that it always matches the current values.

### Reviewer / operator

72. As a reviewer, I want to start Postgres, the API and the dashboard with one docker compose command, so that I can evaluate the work quickly.
73. As a reviewer, I want migrations to run automatically when the API container starts, so that the database schema is always ready.
74. As a reviewer, I want each app to also build and run from its own Dockerfile, so that I can check them separately.
75. As a reviewer, I want a README covering setup, environment variables, migrations, tests, Docker, assumptions and extras, so that I can follow it without asking.
76. As a reviewer, I want to run the backend test suite with one command, so that I can verify the rule engine and the API.
77. As a reviewer, I want to run frontend unit tests and an end-to-end suite, so that I can verify the dashboard.
78. As an operator, I want the API base URL, database URL and CORS origins set by environment, so that I can deploy to a free host later without code changes.

## Implementation Decisions

### Repository

- Monorepo with a backend app and a frontend app at the top level, plus a docker compose file and README at the root. Domain vocabulary in the root glossary.
- Local git, Conventional Commits, one commit per slice. No push without an explicit go-ahead.

### Backend architecture (Models → Services → Resources)

- **Config module**: reads `DATABASE_URL` (Postgres by default), `CORS_ORIGINS` (comma-separated list; defaults to the Angular dev origin), and `PORT`. App factory pattern so tests can build an app with a test database URL.
- **Model layer**: one `Patient` SQLAlchemy model. Columns: integer primary key; name (string, required); age (integer, required); notes (text, nullable); check_datetime (naive datetime, required, UTC by convention); blood_group (database enum of the eight strings, nullable); status (database enum Pending / Checked / Failed, default Pending); created_at (set on insert); updated_at (set on insert and on every update). Timestamps are naive UTC set by the application.
- **Migrations**: Flask-Migrate over Alembic, initialised in the backend app, configured against the model metadata, with one initial migration creating the patients table and both enum types. The migrations directory is committed.
- **Status rules engine**: a standalone pure function `evaluate_patient_status(patient) -> str`, depending on nothing but the patient's values and the current UTC time (injectable "now" for tests via an optional parameter with a sensible default). Rules in order: age out of 0..120 → Failed; name containing a digit or shorter than 2 characters → Failed; check datetime later than now (UTC) → Failed; notes containing "urgent" case-insensitively → Checked; otherwise Pending. An empty name fails the name rule.
- **Validation (Pydantic v2)**: a `PatientInput` schema with field-level strictness: name strict string, age strict integer (rejects booleans, floats and numeric strings), notes optional strict string, blood_group optional literal of the eight strings, check_datetime parsed from an ISO 8601 string (offset values converted to UTC, no-offset values treated as UTC, result stored naive). No trimming. Unknown fields such as status and timestamps are ignored. For create, a present id is a validation error. Pydantic errors are mapped to `{"message": "Validation failed", "errors": {<field>: <message>}}`.
- **Service layer**: `PatientService` functions own all business behaviour: list all (ordered by id), list page (search on name or notes case-insensitively, page and per_page, total count), get by id, create, replace (full replace of the five input fields), delete, and batch upsert. Each create and replace computes the status with the rules engine from the values being saved. Domain errors (`NotFound`, `ValidationFailed`) are raised by services and translated to HTTP by the resource layer.
- **Batch upsert**: input must be a JSON list, else 400. Items processed in order. Each item: not an object → failed; validation error → failed with the error message; id present but unknown → failed with reason "not found"; id present and known → full replace as PUT; id absent → create. Each item runs inside its own savepoint so a database error rolls back only that item. Response 200 `{success: [patient...], failed: [{item, reason}...]}`. Duplicate ids within one batch are applied in order (last write wins).
- **Resource layer (Flask-RESTX)**: one `/patients` namespace. Thin resources: parse JSON, call the service, marshal the response. RESTX models describe Patient (output), PatientInput (input), PageEnvelope, UpsertBatchResult and Error so Swagger documents every endpoint, status code and schema. Global error handlers return `{"message": ...}` JSON for 400, 404, 405 and 500.
- **Server-side search and paging (bonus extension)**: `GET /patients` with no query parameters returns the plain array. When any of `search`, `page`, `per_page` is present, it returns `{items, total, page, per_page}`. Defaults: page 1, per_page 5; per_page capped (e.g. 100); non-integer or below-1 values → 400. A page beyond the last returns empty items with the real total; the client clamps.
- **CORS**: Flask-CORS with origins from `CORS_ORIGINS`.
- **Runtime**: gunicorn in the container; the container entrypoint runs `flask db upgrade` before starting the server. Development via the Flask dev server through Poetry.

### API contract (unchanged from task; extension added)

- Patient output shape exactly as the task's example: snake_case fields, naive UTC ISO datetimes (seconds precision), notes and blood_group nullable.
- Error shape: `{"message": "..."}`; 400 may add `errors` keyed by field.
- Page envelope (extension): `{items: Patient[], total: number, page: number, per_page: number}`.
- If Swagger and the README contract ever differ, Swagger is fixed to match and the README notes it.

### Frontend architecture (Angular, standalone, strict)

- Latest stable Angular, standalone components, strict TypeScript and strict templates, no `any`. Bootstrap 5 and ng-bootstrap (modal for delete confirmation, toast for save messages, pagination component, dropdown/collapse for the navbar). Mobile-first layout.
- **Environment files** hold `apiBaseUrl`. Development points to the local API. The production file's value is replaced at Docker build time from an `API_BASE_URL` build argument. No URL is hard-coded in components or services.
- **Types**: `Patient`, `PatientInput`, `PatientStatus`, `BloodGroup`, `UpsertBatchResult` exactly as in the task, plus `PatientPage` for the envelope and `ApiError` for error bodies.
- **PatientService** (typed, Observable-based): `list()`, `listPage(query)`, `get(id)`, `create(input)`, `update(id, input)`, `delete(id)`, `upsertBatch(items)`. Errors normalised into a typed `ApiError` (message plus optional field errors) via one HTTP error mapping, so components show the server's message.
- **PatientStore** (signals; root-provided): holds the full patient list from the plain `GET /patients`, loaded once at app start. Exposes `patients` (read-only signal), `summary` (computed counts per status), a `changed` version signal list pages can react to, and mutation methods (`create`, `update`, `remove`, `importBatch`) that call `PatientService` and then patch the list from the API response: add on create, replace on update, remove on delete, add/replace each `success` item on batch. This is the only place mutations happen, so the summary updates instantly and without polling. Chosen over a BehaviorSubject because signals give synchronous reads, derived `computed()` state and no manual subscription teardown; the README explains this.
- **Navigation bar** (a sibling of the routed views, not a parent of them): renders the status summary from `PatientStore.summary`. No @Input/@Output between it and the components that change patients.
- **Patient list page** (`/patients`): reads `search` and `page` from query params, calls `listPage` with per_page 5, keeps explicit `loading`, `error` and `page` signals, debounces search input by 300 ms, writes search and page back to query params (replace URL on typing, push on page change), clamps an out-of-range page to the last page, re-fetches the current page whenever the store reports a change, toggles table/card layout persisted in localStorage, shows status badges, and offers Retry on error. Uses lifecycle hooks (`ngOnInit` to subscribe to query params, `ngOnDestroy` for teardown).
- **Patient detail page** (`/patients/:id`): loads via `get(id)`, shows every field with readable local-time datetimes and the UTC value on hover, a not-found state for 404, a generic error state with Retry otherwise, Edit and Delete actions, and Back to list that restores the previous search and page (the list's last query params are remembered in a small navigation-state holder; falls back to `/patients`).
- **Patient form page** (`/patients/new`, `/patients/:id/edit`): Reactive Form with name (required), age (required, integer), notes (optional), check_datetime (required, `datetime-local`), blood_group (select of the eight values or none). No status field and no rule-engine checks. On submit converts local datetime to UTC ISO with `Z`, calls the store, shows a toast "Saved — status: <status>", navigates to the detail page. Server 400 field errors are attached to matching controls; the message is shown in an alert.
- **Delete**: ng-bootstrap modal confirmation, then store `remove`, a toast, and the list re-fetches its page (on the detail page, navigate back to the list).
- **Batch import page** (`/patients/import`): textarea plus file picker; format auto-detected (JSON if it parses as JSON, else CSV). CSV parser handles a header row, quoted fields, empty cells as null, and numeric `id`/`age` as numbers (non-numeric left as strings so the server rejects them). Sends the list via the store, then shows success and failed tables with each failure's reason.
- **Datetime helpers** (pure): API naive UTC string → `Date`; `datetime-local` value → UTC ISO with `Z`; API value → `datetime-local` value for editing.
- **Not-found route** for unknown paths; default route redirects to `/patients`.

### Docker and configuration

- Backend Dockerfile: Python 3.12 slim, Poetry installs main dependencies only, entrypoint runs migrations then gunicorn on `$PORT`.
- Frontend Dockerfile: multi-stage Node build with `API_BASE_URL` build argument, served by nginx with SPA fallback to the index page.
- Docker compose: Postgres with a healthcheck and a named volume, the API waiting for a healthy database, the dashboard on its own port; a separate test database for the pytest suite.
- Environment variables documented in README and in example env files: `DATABASE_URL`, `TEST_DATABASE_URL`, `CORS_ORIGINS`, `PORT`, `API_BASE_URL` (frontend build).

## Testing Decisions

- Good tests exercise external behaviour through the highest seam and never assert on internals (no private helpers, no ORM calls, no component internals). A test should keep passing through any refactor that preserves behaviour.
- Agreed seams (five):
  1. **Backend HTTP API**: Flask test client against a real Postgres test database (via docker compose). Covers every endpoint, every 400 case from the task (age "abc", bool/float age, missing name/check_datetime, bad datetime, bad blood group, id on create, non-list batch), status integration (age 150 stored as Failed, name "A", "J4ne", empty name, future datetime, "URGENT" notes → Checked, client status ignored), PUT full-replace semantics, 204/404 on delete, ordering, batch partial success including "not found", and the paging envelope (search, page, clamping, bad params).
  2. **Rule engine**: pure unit tests of `evaluate_patient_status` with an injected "now": each rule, boundaries (age -1, 0, 120, 121; name length 1 vs 2), rule order when several rules apply, case-insensitive "urgent".
  3. **PatientStore** (frontend): summary counts after initial load, create, update (status change moves a count), delete, and batch import; HTTP mocked at the HttpClient level.
  4. **Pure helpers** (frontend): CSV parser (header, quotes, empties, numeric coercion) and datetime conversion (local ↔ UTC).
  5. **Playwright end to end** against the running dashboard and API: create a patient and see the badge, toast and nav summary change; open detail, edit, delete with confirmation; unknown id shows not-found; search and page reflected in the URL; batch import shows success and failed rows.
- Prior art: none in the repo (greenfield). Use pytest fixtures for the app and a clean database per test; Angular's default unit-test runner; Playwright's standard config.

## Out of Scope

- Live deployment to a public host (configuration is deploy-ready; deploying is a later, separate step).
- Authentication, authorization and multi-tenant concerns.
- Soft delete, audit history and status history.
- Server-side sorting or filtering beyond search on name or notes.
- Re-evaluating stored statuses as time passes (status is computed only on create and update, per the task).
- Internationalisation.

## Further Notes

- Golden rule: the API contract wins over frontend convenience. The frontend never sends status and never computes it.
- The task's TypeScript `PatientInput` type is used as-is for create and update; the batch item type adds an optional id.
- Search on notes replaces the original task's search on email, since patients have no email.
- Status reflects the check datetime relative to the moment of saving; a future-dated patient stays Failed until edited.
