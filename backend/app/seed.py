"""`flask seed`: fill the database with realistic demo patients.

Patients go through the normal service layer (batch upsert), so validation and the status
rules apply exactly as they do for API clients. The generator is deterministic for a given
--random-seed, and deliberately includes records that break each status rule so the dashboard
shows all three statuses.
"""

import json
import random
from datetime import datetime, timedelta
from typing import Any

import click
from flask import Flask
from sqlalchemy import delete

from app.clock import utcnow
from app.extensions import db
from app.models.patient import BLOOD_GROUPS, Patient
from app.services import patient_service

FIRST_NAMES = [
    "Aarav", "Maya", "Liam", "Sofia", "Noah", "Amara", "Ethan", "Priya", "Lucas", "Zara",
    "Mateo", "Hana", "Oliver", "Leila", "Kenji", "Nadia", "Samuel", "Ines", "Rohan", "Elena",
    "David", "Anika", "Jonas", "Chloe", "Tariq", "Grace", "Felix", "Mei", "Omar", "Isla",
]
LAST_NAMES = [
    "Sharma", "Okafor", "Nguyen", "Rossi", "Haddad", "Kowalski", "Tanaka", "Mensah", "Silva",
    "Schmidt", "Rana", "Magar", "Fischer", "Costa", "Ibrahim", "Larsen", "Patel", "Moreau",
    "Novak", "Andersen",
]
ROUTINE_NOTES = [
    "Routine annual check-up.",
    "Blood pressure slightly elevated; recheck in two weeks.",
    "Follow-up after minor knee injury.",
    "Vaccination record updated.",
    "Reports mild seasonal allergies.",
    "Pre-employment health screening.",
    "Cholesterol panel requested.",
    "Discussed diet and exercise plan.",
]
URGENT_NOTES = [
    "Urgent: chest pain reported during check.",
    "URGENT follow-up for abnormal ECG.",
    "Urgent referral to cardiology.",
    "Shortness of breath, urgent review requested.",
]


def generate_patients(count: int, rng: random.Random, now: datetime) -> list[dict[str, Any]]:
    """Build `count` patient inputs (API shape). Mix: mostly valid, some urgent, some rule-breaking."""
    patients: list[dict[str, Any]] = []
    for index in range(count):
        name = f"{rng.choice(FIRST_NAMES)} {rng.choice(LAST_NAMES)}"
        age = rng.randint(1, 95)
        notes: str | None = rng.choice(ROUTINE_NOTES) if rng.random() < 0.7 else None
        check = now - timedelta(days=rng.randint(0, 60), hours=rng.randint(0, 23), minutes=rng.randint(0, 59))

        # Cycle through cases so every status is represented regardless of count.
        case = index % 10
        if case in (1, 5):
            notes = rng.choice(URGENT_NOTES)  # Checked
        elif case == 3:
            age = rng.choice([121, 135, 150, -2])  # Failed: age out of range
        elif case == 7:
            name = rng.choice(["J4ne Doe", "A", "Patient 007"])  # Failed: digits or too short
        elif case == 9:
            check = now + timedelta(days=rng.randint(1, 30))  # Failed: future check

        patients.append(
            {
                "name": name,
                "age": age,
                "notes": notes,
                "check_datetime": check.replace(microsecond=0).isoformat(),
                "blood_group": rng.choice([*BLOOD_GROUPS, None]),
            }
        )
    return patients


def register_seed_command(app: Flask) -> None:
    @app.cli.command("seed")
    @click.option("--count", default=30, show_default=True, type=click.IntRange(1, 500), help="Patients to create.")
    @click.option("--random-seed", default=42, show_default=True, type=int, help="Same seed, same data.")
    @click.option("--clear", is_flag=True, help="Delete ALL existing patients first.")
    @click.option("--yes", is_flag=True, help="Do not ask for confirmation with --clear.")
    @click.option(
        "--print-json",
        is_flag=True,
        help="Print the patients as a JSON list instead of saving them (pipe into POST /patients/upsert-batch).",
    )
    def seed(count: int, random_seed: int, clear: bool, yes: bool, print_json: bool) -> None:
        """Add realistic demo patients."""
        patients = generate_patients(count, random.Random(random_seed), utcnow())
        if print_json:
            click.echo(json.dumps(patients, indent=2))
            return

        if clear:
            if not yes:
                click.confirm("Delete ALL existing patients before seeding?", abort=True)
            db.session.execute(delete(Patient))
            db.session.commit()

        result = patient_service.upsert_batch(patients)
        statuses: dict[str, int] = {}
        for patient in result.success:
            statuses[patient.status] = statuses.get(patient.status, 0) + 1
        summary = ", ".join(f"{status} {n}" for status, n in sorted(statuses.items()))
        click.echo(f"Seeded {len(result.success)} patients ({summary}); {len(result.failed)} failed.")
        for failure in result.failed:
            click.echo(f"  failed: {failure['reason']}", err=True)
