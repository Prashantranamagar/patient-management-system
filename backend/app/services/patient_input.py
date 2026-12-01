"""Validation of patient input (the five client-editable fields).

Types are strict: no coercion and no trimming. Values of the right type that break a
business rule are *not* rejected here; the status rules engine marks them Failed.
"""

from datetime import UTC, datetime
from typing import Annotated, Any, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, StrictInt, StrictStr
from pydantic import ValidationError as PydanticValidationError

from app.services.errors import ValidationFailed

# Storage is a 32-bit integer column; values outside it are invalid input, not a status rule.
INT32_MIN, INT32_MAX = -(2**31), 2**31 - 1
# Size caps keep a single record bounded; they are input-shape limits, not status rules.
MAX_NAME_LENGTH = 200
MAX_NOTES_LENGTH = 5000

BloodGroup = Literal["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]


def parse_iso_datetime_as_naive_utc(value: Any) -> datetime:
    """Accept an ISO 8601 string; values without an offset are UTC. Returns naive UTC."""
    if not isinstance(value, str):
        raise ValueError("must be an ISO 8601 datetime string")
    try:
        parsed = datetime.fromisoformat(value)
    except ValueError as exc:
        raise ValueError("must be an ISO 8601 datetime string") from exc
    if parsed.tzinfo is not None:
        parsed = parsed.astimezone(UTC).replace(tzinfo=None)
    return parsed


IsoUtcDatetime = Annotated[datetime, BeforeValidator(parse_iso_datetime_as_naive_utc)]


class PatientInput(BaseModel):
    # id, status and timestamps are server-owned and silently ignored.
    model_config = ConfigDict(extra="ignore", frozen=True)

    name: Annotated[StrictStr, Field(max_length=MAX_NAME_LENGTH)]
    age: Annotated[StrictInt, Field(ge=INT32_MIN, le=INT32_MAX)]
    notes: Annotated[StrictStr, Field(max_length=MAX_NOTES_LENGTH)] | None = None
    check_datetime: IsoUtcDatetime
    blood_group: BloodGroup | None = None


def _clean_message(message: str) -> str:
    return message.removeprefix("Value error, ")


def validate_patient_input(data: Any) -> PatientInput:
    if not isinstance(data, dict):
        raise ValidationFailed({}, "Request body must be a JSON object")
    try:
        return PatientInput.model_validate(data)
    except PydanticValidationError as exc:
        errors: dict[str, str] = {}
        for error in exc.errors():
            field = str(error["loc"][0]) if error["loc"] else "body"
            errors.setdefault(field, _clean_message(error["msg"]))
        raise ValidationFailed(errors) from None
