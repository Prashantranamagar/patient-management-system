from datetime import UTC, datetime, timedelta

import pytest

PAST = "2026-11-10T09:30:00"


def payload(**overrides):
    body = {
        "name": "Jane Doe",
        "age": 42,
        "notes": "Urgent follow-up",
        "check_datetime": PAST,
        "blood_group": "AB+",
    }
    body.update(overrides)
    return body


def create(client, **overrides):
    response = client.post("/patients", json=payload(**overrides))
    assert response.status_code == 201, response.get_json()
    return response.get_json()


# ---------- create ----------


def test_create_returns_patient_with_computed_status(client):
    patient = create(client)
    assert patient["id"] == 1
    assert patient["name"] == "Jane Doe"
    assert patient["check_datetime"] == PAST
    assert patient["blood_group"] == "AB+"
    assert patient["status"] == "Checked"
    assert set(patient) == {
        "id", "name", "age", "notes", "check_datetime", "blood_group", "status", "created_at", "updated_at",
    }
    datetime.fromisoformat(patient["created_at"])  # naive ISO string


def test_create_ignores_client_status(client):
    assert create(client, status="Checked", notes=None)["status"] == "Pending"


@pytest.mark.parametrize(
    "overrides, expected_status",
    [
        ({"age": 150}, "Failed"),
        ({"age": -3}, "Failed"),
        ({"name": "A"}, "Failed"),
        ({"name": "J4ne"}, "Failed"),
        ({"name": ""}, "Failed"),
        ({"notes": None}, "Pending"),
    ],
)
def test_rule_breaking_values_are_stored_with_status(client, overrides, expected_status):
    patient = create(client, **overrides)
    assert patient["status"] == expected_status
    assert client.get(f"/patients/{patient['id']}").get_json()["status"] == expected_status


def test_future_check_datetime_is_stored_as_failed(client):
    future = (datetime.now(UTC) + timedelta(days=1)).replace(tzinfo=None).isoformat()
    assert create(client, check_datetime=future)["status"] == "Failed"


def test_optional_fields_may_be_omitted(client):
    body = payload()
    del body["notes"], body["blood_group"]
    response = client.post("/patients", json=body)
    assert response.status_code == 201
    assert response.get_json()["notes"] is None
    assert response.get_json()["blood_group"] is None


@pytest.mark.parametrize(
    "overrides, field",
    [
        ({"age": "abc"}, "age"),
        ({"age": "42"}, "age"),
        ({"age": 42.0}, "age"),
        ({"age": True}, "age"),
        ({"age": 2**40}, "age"),
        ({"name": 123}, "name"),
        ({"notes": 5}, "notes"),
        ({"check_datetime": "not a date"}, "check_datetime"),
        ({"check_datetime": 1700000000}, "check_datetime"),
        ({"blood_group": "C+"}, "blood_group"),
        ({"blood_group": "ab+"}, "blood_group"),
        ({"id": 99}, "id"),
    ],
)
def test_create_invalid_input_is_400_and_stores_nothing(client, overrides, field):
    response = client.post("/patients", json=payload(**overrides))
    assert response.status_code == 400
    body = response.get_json()
    assert body["message"]
    assert field in body["errors"]
    assert client.get("/patients").get_json() == []


@pytest.mark.parametrize("missing", ["name", "age", "check_datetime"])
def test_create_missing_required_field_is_400(client, missing):
    body = payload()
    del body[missing]
    response = client.post("/patients", json=body)
    assert response.status_code == 400
    assert missing in response.get_json()["errors"]


@pytest.mark.parametrize("body", ["[]", "not json", "null", '"text"'])
def test_create_non_object_body_is_400(client, body):
    response = client.post("/patients", data=body, content_type="application/json")
    assert response.status_code == 400
    assert response.get_json()["message"]


def test_datetime_with_offset_is_converted_to_naive_utc(client):
    patient = create(client, check_datetime="2026-11-10T11:30:00+02:00")
    assert patient["check_datetime"] == "2026-11-10T09:30:00"
    patient = create(client, check_datetime="2026-11-10T09:30:00Z")
    assert patient["check_datetime"] == "2026-11-10T09:30:00"


# ---------- read ----------


def test_list_is_ordered_by_id(client):
    for name in ["Cara", "Abe", "Bea"]:
        create(client, name=name)
    patients = client.get("/patients").get_json()
    assert [p["id"] for p in patients] == [1, 2, 3]
    assert [p["name"] for p in patients] == ["Cara", "Abe", "Bea"]


def test_get_unknown_patient_is_404_json(client):
    response = client.get("/patients/999")
    assert response.status_code == 404
    assert "message" in response.get_json()


def test_unknown_route_is_json_404(client):
    response = client.get("/nope")
    assert response.status_code == 404
    assert "message" in response.get_json()


# ---------- update ----------


def test_put_is_full_replace_and_recomputes_status(client):
    patient = create(client)
    response = client.put(
        f"/patients/{patient['id']}",
        json={"name": "Jane Roe", "age": 150, "check_datetime": PAST, "id": 77, "status": "Pending",
              "created_at": "2000-01-01T00:00:00"},
    )
    assert response.status_code == 200
    updated = response.get_json()
    assert updated["id"] == patient["id"]
    assert updated["name"] == "Jane Roe"
    assert updated["notes"] is None
    assert updated["blood_group"] is None
    assert updated["status"] == "Failed"
    assert updated["created_at"] == patient["created_at"]


def test_put_missing_required_field_is_400(client):
    patient = create(client)
    response = client.put(f"/patients/{patient['id']}", json={"name": "Jane", "age": 3})
    assert response.status_code == 400
    assert "check_datetime" in response.get_json()["errors"]
    assert client.get(f"/patients/{patient['id']}").get_json() == patient


def test_put_unknown_patient_is_404(client):
    response = client.put("/patients/999", json=payload())
    assert response.status_code == 404


# ---------- delete ----------


def test_delete_returns_204_then_404(client):
    patient = create(client)
    response = client.delete(f"/patients/{patient['id']}")
    assert response.status_code == 204
    assert response.data == b""
    assert client.get(f"/patients/{patient['id']}").status_code == 404
    assert client.delete(f"/patients/{patient['id']}").status_code == 404


# ---------- batch upsert ----------


def test_upsert_batch_partial_success(client):
    existing = create(client, notes=None)
    items = [
        {"id": existing["id"], "name": "Updated", "age": 30, "check_datetime": PAST, "notes": "urgent"},
        {"name": "New One", "age": 20, "check_datetime": PAST, "status": "Checked"},
        {"id": 999, "name": "Ghost", "age": 20, "check_datetime": PAST},
        {"name": "Bad", "age": "abc", "check_datetime": PAST},
        {"name": "Old", "age": 150, "check_datetime": PAST},
        "not an object",
    ]
    response = client.post("/patients/upsert-batch", json=items)
    assert response.status_code == 200
    body = response.get_json()

    assert [(p["name"], p["status"]) for p in body["success"]] == [
        ("Updated", "Checked"),
        ("New One", "Pending"),
        ("Old", "Failed"),
    ]
    assert body["success"][0]["id"] == existing["id"]
    failed = body["failed"]
    assert [f["item"] for f in failed] == [items[2], items[3], items[5]]
    assert failed[0]["reason"] == "not found"
    assert "age" in failed[1]["reason"]
    assert failed[2]["reason"]

    names = [p["name"] for p in client.get("/patients").get_json()]
    assert names == ["Updated", "New One", "Old"]


def test_upsert_batch_all_failing_is_still_200(client):
    response = client.post("/patients/upsert-batch", json=[{"id": 1, "name": "X", "age": 1, "check_datetime": PAST}])
    assert response.status_code == 200
    assert response.get_json() == {
        "success": [],
        "failed": [{"item": {"id": 1, "name": "X", "age": 1, "check_datetime": PAST}, "reason": "not found"}],
    }


def test_upsert_batch_invalid_id_type_fails_item(client):
    response = client.post("/patients/upsert-batch", json=[{"id": "1", "name": "Xy", "age": 1, "check_datetime": PAST}])
    assert response.status_code == 200
    assert "id" in response.get_json()["failed"][0]["reason"]


@pytest.mark.parametrize("body", [{"name": "x"}, "text", 5])
def test_upsert_batch_requires_a_list(client, body):
    response = client.post("/patients/upsert-batch", json=body)
    assert response.status_code == 400
    assert response.get_json()["message"]


def test_upsert_batch_empty_list(client):
    response = client.post("/patients/upsert-batch", json=[])
    assert response.status_code == 200
    assert response.get_json() == {"success": [], "failed": []}


# ---------- server-side search and paging (extension) ----------


def seed(client, count=7):
    for i in range(count):
        create(client, name=f"Patient {chr(65 + i)}x", notes="routine" if i % 2 else "needs review")


def test_paging_envelope(client):
    seed(client)
    body = client.get("/patients?page=2&per_page=5").get_json()
    assert body["total"] == 7
    assert body["page"] == 2
    assert body["per_page"] == 5
    assert [p["id"] for p in body["items"]] == [6, 7]


def test_paging_defaults_to_five_per_page(client):
    seed(client)
    body = client.get("/patients?page=1").get_json()
    assert len(body["items"]) == 5 and body["per_page"] == 5


def test_search_matches_name_or_notes_case_insensitively(client):
    create(client, name="Jane Doe", notes=None)
    create(client, name="Bob", notes="Follow up with JANE")
    create(client, name="Carl", notes="nothing")
    body = client.get("/patients?search=jane").get_json()
    assert [p["name"] for p in body["items"]] == ["Jane Doe", "Bob"]
    assert body["total"] == 2


def test_search_treats_wildcards_literally(client):
    create(client, name="Ann", notes="100% fine")
    create(client, name="Ben", notes="all fine")
    assert client.get("/patients?search=%25").get_json()["total"] == 1


def test_page_beyond_last_is_empty_with_total(client):
    seed(client, 3)
    body = client.get("/patients?page=9").get_json()
    assert body["items"] == [] and body["total"] == 3


@pytest.mark.parametrize("query", ["page=0", "page=abc", "per_page=0", "per_page=101"])
def test_invalid_paging_params_are_400(client, query):
    response = client.get(f"/patients?{query}")
    assert response.status_code == 400
    assert response.get_json()["errors"]


def test_plain_list_unaffected_by_paging_extension(client):
    seed(client)
    assert isinstance(client.get("/patients").get_json(), list)


# ---------- docs and CORS ----------


def test_swagger_spec_documents_endpoints(client):
    spec = client.get("/swagger.json").get_json()
    assert {"/patients", "/patients/{patient_id}", "/patients/upsert-batch"} <= set(spec["paths"])
    assert {"Patient", "PatientInput", "UpsertBatchResult", "Error"} <= set(spec["definitions"])


def test_cors_allows_configured_origin(client):
    response = client.get("/patients", headers={"Origin": "http://localhost:4200"})
    assert response.headers.get("Access-Control-Allow-Origin") == "http://localhost:4200"
