import json
import random
from datetime import datetime

from app.seed import generate_patients

NOW = datetime(2026, 12, 1, 12, 0, 0)


def test_generator_is_deterministic_and_covers_every_case():
    first = generate_patients(20, random.Random(7), NOW)
    assert first == generate_patients(20, random.Random(7), NOW)
    assert any(p["age"] > 120 or p["age"] < 0 for p in first)
    assert any("urgent" in (p["notes"] or "").lower() for p in first)
    assert any(datetime.fromisoformat(p["check_datetime"]) > NOW for p in first)


def test_seed_command_saves_patients_with_all_statuses(app, client):
    result = app.test_cli_runner().invoke(args=["seed", "--count", "20"])
    assert result.exit_code == 0, result.output
    assert "Seeded 20 patients" in result.output
    statuses = {p["status"] for p in client.get("/patients").get_json()}
    assert statuses == {"Pending", "Checked", "Failed"}


def test_seed_clear_replaces_existing_patients(app, client):
    runner = app.test_cli_runner()
    runner.invoke(args=["seed", "--count", "5"])
    result = runner.invoke(args=["seed", "--count", "3", "--clear", "--yes"])
    assert result.exit_code == 0, result.output
    assert len(client.get("/patients").get_json()) == 3


def test_seed_print_json_outputs_valid_payload_without_saving(app, client):
    result = app.test_cli_runner().invoke(args=["seed", "--count", "4", "--print-json"])
    assert result.exit_code == 0
    items = json.loads(result.output)
    assert len(items) == 4 and {"name", "age", "check_datetime"} <= set(items[0])
    assert client.get("/patients").get_json() == []
