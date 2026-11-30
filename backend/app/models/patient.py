from datetime import datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import DateTime, Enum, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.clock import utcnow
from app.extensions import db

BLOOD_GROUPS = ("A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-")


class PatientStatus(StrEnum):
    PENDING = "Pending"
    CHECKED = "Checked"
    FAILED = "Failed"


class Patient(db.Model):
    __tablename__ = "patients"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    age: Mapped[int] = mapped_column(Integer, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    # All datetimes are stored as naive UTC.
    check_datetime: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    blood_group: Mapped[str | None] = mapped_column(
        Enum(*BLOOD_GROUPS, name="blood_group"), nullable=True
    )
    status: Mapped[str] = mapped_column(
        Enum(*(s.value for s in PatientStatus), name="patient_status"),
        nullable=False,
        default=PatientStatus.PENDING.value,
        server_default=PatientStatus.PENDING.value,
    )
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utcnow, onupdate=utcnow
    )

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "age": self.age,
            "notes": self.notes,
            "check_datetime": self.check_datetime.isoformat(),
            "blood_group": self.blood_group,
            "status": self.status,
            "created_at": self.created_at.isoformat(),
            "updated_at": self.updated_at.isoformat(),
        }
