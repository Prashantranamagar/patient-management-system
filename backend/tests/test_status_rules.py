from dataclasses import dataclass
from datetime import datetime, timedelta

import pytest

from app.services.status_rules import evaluate_patient_status

NOW = datetime(2026, 11, 30, 12, 0, 0)


@dataclass
class P:
    name: str = "Jane Doe"
    age: int = 42
    notes: str | None = None
    check_datetime: datetime = NOW - timedelta(days=1)


def status(**overrides) -> str:
    return evaluate_patient_status(P(**overrides), now=NOW)


def test_default_is_pending():
    assert status() == "Pending"


@pytest.mark.parametrize("age, expected", [(-1, "Failed"), (0, "Pending"), (120, "Pending"), (121, "Failed"), (150, "Failed")])
def test_age_bounds(age, expected):
    assert status(age=age) == expected


@pytest.mark.parametrize(
    "name, expected",
    [("", "Failed"), ("A", "Failed"), ("Al", "Pending"), ("J4ne", "Failed"), ("Jane 2nd", "Failed")],
)
def test_name_rule(name, expected):
    assert status(name=name) == expected


def test_future_check_datetime_fails():
    assert status(check_datetime=NOW + timedelta(seconds=1)) == "Failed"


def test_check_datetime_equal_to_now_is_not_future():
    assert status(check_datetime=NOW) == "Pending"


@pytest.mark.parametrize("notes", ["urgent", "URGENT follow-up", "Needs an Urgent review"])
def test_urgent_notes_are_checked(notes):
    assert status(notes=notes) == "Checked"


@pytest.mark.parametrize("notes", [None, "", "routine"])
def test_non_urgent_notes_stay_pending(notes):
    assert status(notes=notes) == "Pending"


def test_rules_apply_in_order_first_match_wins():
    # Failing rules beat the "urgent" rule.
    assert status(age=150, notes="urgent") == "Failed"
    assert status(name="A", notes="urgent") == "Failed"
    assert status(check_datetime=NOW + timedelta(days=1), notes="urgent") == "Failed"


def test_default_now_is_current_utc_time():
    future = datetime.now() + timedelta(days=365 * 10)
    assert evaluate_patient_status(P(check_datetime=future)) == "Failed"
