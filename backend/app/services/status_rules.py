"""Status rules engine: computes a patient's status from its own values.

Rules are checked in order and the first match wins:
1. age < 0 or age > 120                       -> Failed
2. name contains a digit or is under 2 chars  -> Failed
3. check_datetime is in the future (UTC)      -> Failed
4. notes contain "urgent" (case-insensitive)  -> Checked
5. otherwise                                  -> Pending
"""

from datetime import datetime
from typing import Protocol

from app.clock import utcnow
from app.models.patient import PatientStatus

MIN_AGE = 0
MAX_AGE = 120
MIN_NAME_LENGTH = 2


class PatientValues(Protocol):
    @property
    def name(self) -> str: ...
    @property
    def age(self) -> int: ...
    @property
    def notes(self) -> str | None: ...
    @property
    def check_datetime(self) -> datetime: ...


def evaluate_patient_status(patient: PatientValues, now: datetime | None = None) -> str:
    """Return "Pending", "Checked" or "Failed". `now` is naive UTC; defaults to the current time."""
    now = now if now is not None else utcnow()

    if patient.age < MIN_AGE or patient.age > MAX_AGE:
        return PatientStatus.FAILED.value
    if len(patient.name) < MIN_NAME_LENGTH or any(ch.isdigit() for ch in patient.name):
        return PatientStatus.FAILED.value
    if patient.check_datetime > now:
        return PatientStatus.FAILED.value
    if patient.notes and "urgent" in patient.notes.lower():
        return PatientStatus.CHECKED.value
    return PatientStatus.PENDING.value
