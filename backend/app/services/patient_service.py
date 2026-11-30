"""Patient business operations. Owns validation, status computation and persistence."""

from dataclasses import dataclass, field
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.exc import SQLAlchemyError

from app.extensions import db
from app.models.patient import Patient
from app.services.errors import NotFoundError, ValidationFailed
from app.services.patient_input import PatientInput, validate_patient_input
from app.services.status_rules import evaluate_patient_status

MAX_PER_PAGE = 100


@dataclass
class PatientPage:
    items: list[Patient]
    total: int
    page: int
    per_page: int


@dataclass
class BatchResult:
    success: list[Patient] = field(default_factory=list)
    failed: list[dict[str, Any]] = field(default_factory=list)


def list_patients() -> list[Patient]:
    return list(db.session.scalars(select(Patient).order_by(Patient.id)))


def search_patients(search: str, page: int, per_page: int) -> PatientPage:
    if page < 1:
        raise ValidationFailed({"page": "must be an integer >= 1"})
    if not 1 <= per_page <= MAX_PER_PAGE:
        raise ValidationFailed({"per_page": f"must be an integer between 1 and {MAX_PER_PAGE}"})

    query = select(Patient)
    if search:
        escaped = search.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        pattern = f"%{escaped}%"
        query = query.where(
            or_(Patient.name.ilike(pattern, escape="\\"), Patient.notes.ilike(pattern, escape="\\"))
        )

    total = db.session.scalar(select(func.count()).select_from(query.subquery())) or 0
    items = db.session.scalars(
        query.order_by(Patient.id).offset((page - 1) * per_page).limit(per_page)
    )
    return PatientPage(items=list(items), total=total, page=page, per_page=per_page)


def get_patient(patient_id: int) -> Patient:
    patient = db.session.get(Patient, patient_id)
    if patient is None:
        raise NotFoundError(f"Patient {patient_id} not found")
    return patient


def _apply_input(patient: Patient, values: PatientInput) -> None:
    """Full replace of the five input fields, then recompute the status from them."""
    patient.name = values.name
    patient.age = values.age
    patient.notes = values.notes
    patient.check_datetime = values.check_datetime
    patient.blood_group = values.blood_group
    patient.status = evaluate_patient_status(values)


def create_patient(data: Any) -> Patient:
    patient = _build_new(data)
    db.session.commit()
    return patient


def _build_new(data: Any) -> Patient:
    if isinstance(data, dict) and "id" in data:
        raise ValidationFailed({"id": "must not be supplied when creating a patient"})
    values = validate_patient_input(data)
    patient = Patient()
    _apply_input(patient, values)
    db.session.add(patient)
    db.session.flush()
    return patient


def replace_patient(patient_id: int, data: Any) -> Patient:
    patient = _replace_existing(patient_id, data)
    db.session.commit()
    return patient


def _replace_existing(patient_id: int, data: Any) -> Patient:
    patient = get_patient(patient_id)
    values = validate_patient_input(data)
    _apply_input(patient, values)
    db.session.flush()
    return patient


def delete_patient(patient_id: int) -> None:
    db.session.delete(get_patient(patient_id))
    db.session.commit()


def upsert_batch(items: list[Any]) -> BatchResult:
    """Create (no id) or fully replace (id) each item; one item's failure never affects another."""
    result = BatchResult()
    for item in items:
        try:
            with db.session.begin_nested():
                patient = _upsert_item(item)
            result.success.append(patient)
        except NotFoundError:
            result.failed.append({"item": item, "reason": "not found"})
        except ValidationFailed as exc:
            result.failed.append({"item": item, "reason": str(exc)})
        except SQLAlchemyError as exc:
            result.failed.append({"item": item, "reason": f"database error: {exc.__class__.__name__}"})
    db.session.commit()
    return result


def _upsert_item(item: Any) -> Patient:
    if not isinstance(item, dict):
        raise ValidationFailed({}, "Item must be a JSON object")
    patient_id = item.get("id")
    if patient_id is None:
        return _build_new({key: value for key, value in item.items() if key != "id"})
    if isinstance(patient_id, bool) or not isinstance(patient_id, int):
        raise ValidationFailed({"id": "must be an integer"})
    return _replace_existing(patient_id, item)
