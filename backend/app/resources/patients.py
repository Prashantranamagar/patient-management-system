"""HTTP layer for /patients: parse the request, call the service, shape the response."""

from typing import Any

from flask import current_app, request
from flask_restx import Namespace, Resource, fields

from app.extensions import batch_limit, limiter, write_limit
from app.models.patient import BLOOD_GROUPS, PatientStatus
from app.services import patient_service
from app.services.errors import ValidationFailed

ns = Namespace("patients", description="Patient records with server-computed status")

STATUSES = [s.value for s in PatientStatus]
NULLABLE_BLOOD_GROUPS = [*BLOOD_GROUPS, None]

patient_input_model = ns.model(
    "PatientInput",
    {
        "name": fields.String(required=True, example="Jane Doe"),
        "age": fields.Integer(required=True, example=42),
        "notes": fields.String(required=False, example="Urgent follow-up", description="Nullable"),
        "check_datetime": fields.DateTime(
            required=True,
            example="2026-11-10T09:30:00",
            description="ISO 8601. No offset means UTC; offsets are converted to UTC.",
        ),
        "blood_group": fields.String(
            required=False, enum=NULLABLE_BLOOD_GROUPS, example="AB+", description="Nullable"
        ),
    },
)

patient_model = ns.inherit(
    "Patient",
    patient_input_model,
    {
        "id": fields.Integer(readonly=True, example=12),
        "status": fields.String(
            readonly=True, enum=STATUSES, example="Checked", description="Computed by the status rules"
        ),
        "created_at": fields.DateTime(readonly=True, example="2026-11-10T09:31:12"),
        "updated_at": fields.DateTime(readonly=True, example="2026-11-10T09:31:12"),
    },
)

batch_item_model = ns.inherit(
    "PatientBatchItem",
    patient_input_model,
    {"id": fields.Integer(required=False, description="Present: replace that patient. Absent: create.")},
)

batch_failure_model = ns.model(
    "PatientBatchFailure",
    {
        "item": fields.Raw(description="The submitted item, as sent"),
        "reason": fields.String(example="not found"),
    },
)

batch_result_model = ns.model(
    "UpsertBatchResult",
    {
        "success": fields.List(fields.Nested(patient_model)),
        "failed": fields.List(fields.Nested(batch_failure_model)),
    },
)

error_model = ns.model(
    "Error",
    {
        "message": fields.String(example="Validation failed"),
        "errors": fields.Raw(description="Per-field messages (400 only)", example={"age": "Input should be a valid integer"}),
    },
)

list_parser = ns.parser()
list_parser.add_argument("search", type=str, location="args", help="Case-insensitive match on name or notes")
list_parser.add_argument("page", type=int, location="args", help="1-based page number (default 1)")
list_parser.add_argument("per_page", type=int, location="args", help="Page size, 1-100 (default 5)")

PAGING_PARAMS = ("search", "page", "per_page")
DEFAULT_PER_PAGE = 5


def _json_body() -> Any:
    body = request.get_json(silent=True)
    if body is None:
        raise ValidationFailed({}, "Request body must be valid JSON")
    return body


def _int_arg(name: str, default: int) -> int:
    raw = request.args.get(name)
    if raw is None or raw == "":
        return default
    try:
        return int(raw)
    except ValueError:
        raise ValidationFailed({name: "must be an integer"}) from None


@ns.route("")
class PatientList(Resource):
    decorators = [limiter.limit(write_limit, methods=["POST"])]

    @ns.doc(
        description=(
            "Without query parameters: every patient as a JSON array ordered by id.\n\n"
            "With any of search, page, per_page (server-side search and paging): an envelope "
            "`{items: Patient[], total: int, page: int, per_page: int}`. Swagger 2.0 cannot declare "
            "two shapes for one status code, so the envelope is described here."
        )
    )
    @ns.expect(list_parser)
    @ns.response(200, "Patients (array), or the paging envelope described above", [patient_model])
    @ns.response(400, "Invalid paging parameters", error_model)
    def get(self):
        if not any(name in request.args for name in PAGING_PARAMS):
            return [p.to_dict() for p in patient_service.list_patients()]
        page = patient_service.search_patients(
            search=request.args.get("search", "").strip(),
            page=_int_arg("page", 1),
            per_page=_int_arg("per_page", DEFAULT_PER_PAGE),
        )
        return {
            "items": [p.to_dict() for p in page.items],
            "total": page.total,
            "page": page.page,
            "per_page": page.per_page,
        }

    @ns.doc(description="Create a patient. Status is computed by the server; id must not be supplied.")
    @ns.expect(patient_input_model)
    @ns.response(201, "Created", patient_model)
    @ns.response(400, "Invalid input", error_model)
    @ns.response(429, "Rate limit exceeded", error_model)
    def post(self):
        return patient_service.create_patient(_json_body()).to_dict(), 201


@ns.route("/<int:patient_id>")
@ns.param("patient_id", "Patient id")
class PatientItem(Resource):
    decorators = [limiter.limit(write_limit, methods=["PUT", "DELETE"])]

    @ns.response(200, "OK", patient_model)
    @ns.response(404, "Unknown id", error_model)
    def get(self, patient_id: int):
        return patient_service.get_patient(patient_id).to_dict()

    @ns.doc(
        description=(
            "Full replace of the five input fields. Omitted notes/blood_group become null. "
            "id, status and timestamps in the body are ignored; status is recomputed."
        )
    )
    @ns.expect(patient_input_model)
    @ns.response(200, "Updated", patient_model)
    @ns.response(400, "Invalid input", error_model)
    @ns.response(404, "Unknown id", error_model)
    def put(self, patient_id: int):
        return patient_service.replace_patient(patient_id, _json_body()).to_dict()

    @ns.response(204, "Deleted")
    @ns.response(404, "Unknown id", error_model)
    def delete(self, patient_id: int):
        patient_service.delete_patient(patient_id)
        return "", 204


@ns.route("/upsert-batch")
class PatientUpsertBatch(Resource):
    decorators = [limiter.limit(batch_limit)]

    @ns.doc(
        description=(
            "Each item: id present -> full replace of that patient (fails with 'not found' if unknown); "
            "id absent -> create. Invalid items are skipped and reported. Always 200 for a JSON list."
        )
    )
    @ns.expect([batch_item_model])
    @ns.response(200, "Per-item results", batch_result_model)
    @ns.response(400, "Body is not a JSON list, or has too many items", error_model)
    @ns.response(429, "Rate limit exceeded", error_model)
    def post(self):
        body = _json_body()
        if not isinstance(body, list):
            raise ValidationFailed({}, "Request body must be a JSON list of patient items")
        max_items = current_app.config["MAX_BATCH_ITEMS"]
        if len(body) > max_items:
            raise ValidationFailed({}, f"A batch may contain at most {max_items} items")
        result = patient_service.upsert_batch(body)
        return {
            "success": [p.to_dict() for p in result.success],
            "failed": result.failed,
        }
