import pytest

from app.extensions import limiter

PAST = "2026-11-10T09:30:00"


@pytest.fixture
def tight_batch_limit(app):
    original = app.config["RATE_LIMIT_BATCH"]
    app.config["RATE_LIMIT_BATCH"] = "2 per minute"
    limiter.reset()
    yield
    app.config["RATE_LIMIT_BATCH"] = original
    limiter.reset()


def test_rate_limit_returns_json_429_with_retry_after(client, tight_batch_limit):
    assert client.post("/patients/upsert-batch", json=[]).status_code == 200
    ok = client.post("/patients/upsert-batch", json=[])
    assert ok.status_code == 200
    assert ok.headers["X-RateLimit-Limit"] == "2"
    assert ok.headers["X-RateLimit-Remaining"] == "0"

    limited = client.post("/patients/upsert-batch", json=[])
    assert limited.status_code == 429
    assert "message" in limited.get_json()
    assert int(limited.headers["Retry-After"]) > 0


def test_health_probes_are_not_rate_limited(client, tight_batch_limit):
    for _ in range(5):
        assert client.get("/health").status_code == 200
    assert client.get("/health/ready").get_json() == {"status": "ok"}


def test_api_responses_carry_security_headers(client):
    response = client.get("/patients")
    headers = response.headers
    assert headers["Content-Security-Policy"].startswith("default-src 'none'")
    assert headers["X-Content-Type-Options"] == "nosniff"
    assert headers["X-Frame-Options"] == "DENY"
    assert headers["Referrer-Policy"] == "no-referrer"
    assert headers["Cache-Control"] == "no-store"
    assert "Strict-Transport-Security" not in headers  # only when HSTS_ENABLED behind HTTPS


def test_swagger_ui_gets_a_policy_that_lets_it_render(client):
    response = client.get("/docs")
    assert response.status_code == 200
    assert "script-src 'self' 'unsafe-inline'" in response.headers["Content-Security-Policy"]


def test_oversized_body_is_rejected_with_json_413(client):
    response = client.post(
        "/patients",
        data=b'{"name": "' + b"x" * (1024 * 1024) + b'"}',
        content_type="application/json",
    )
    assert response.status_code == 413
    assert "message" in response.get_json()


def test_batch_size_is_capped(client, app):
    items = [{"name": "Jane", "age": 1, "check_datetime": PAST}] * (app.config["MAX_BATCH_ITEMS"] + 1)
    response = client.post("/patients/upsert-batch", json=items)
    assert response.status_code == 400
    assert "at most" in response.get_json()["message"]


@pytest.mark.parametrize("field, length", [("name", 201), ("notes", 5001)])
def test_overlong_text_is_invalid_input(client, field, length):
    body = {"name": "Jane", "age": 1, "check_datetime": PAST, field: "a" * length}
    response = client.post("/patients", json=body)
    assert response.status_code == 400
    assert field in response.get_json()["errors"]


def test_cors_preflight_allows_only_needed_methods_and_headers(client):
    response = client.options(
        "/patients",
        headers={
            "Origin": "http://localhost:4200",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "Content-Type",
        },
    )
    assert response.headers["Access-Control-Allow-Origin"] == "http://localhost:4200"
    assert "PATCH" not in response.headers["Access-Control-Allow-Methods"]


def test_unknown_origin_gets_no_cors_grant(client):
    response = client.get("/patients", headers={"Origin": "https://evil.example"})
    assert "Access-Control-Allow-Origin" not in response.headers


def test_unexpected_errors_do_not_leak_details(client, monkeypatch):
    from app.services import patient_service

    def boom():
        raise RuntimeError("secret connection string")

    monkeypatch.setattr(patient_service, "list_patients", boom)
    response = client.get("/patients")
    assert response.status_code == 500
    assert response.get_json() == {"message": "Internal server error"}


def test_liveness_reports_the_release(client, app):
    assert client.get("/health").get_json() == {"status": "ok", "release": "dev"}
    app.config["RELEASE"] = "3fd18c77f0c9"
    try:
        assert client.get("/health").get_json()["release"] == "3fd18c77f0c9"
    finally:
        app.config["RELEASE"] = "dev"


def _remaining(response) -> int:
    return int(response.headers["X-RateLimit-Remaining"])


def test_rate_limit_keys_on_remote_address_by_default(client, tight_batch_limit):
    # Without CLIENT_IP_HEADER, a client-sent header must not open a fresh bucket.
    first = client.post("/patients/upsert-batch", json=[])
    forged = client.post("/patients/upsert-batch", json=[], headers={"CF-Connecting-IP": "203.0.113.7"})
    assert _remaining(forged) == _remaining(first) - 1


def test_rate_limit_keys_on_configured_client_ip_header(client, app, tight_batch_limit):
    app.config["CLIENT_IP_HEADER"] = "CF-Connecting-IP"
    try:
        a1 = client.post("/patients/upsert-batch", json=[], headers={"CF-Connecting-IP": "198.51.100.1"})
        b1 = client.post("/patients/upsert-batch", json=[], headers={"CF-Connecting-IP": "198.51.100.2"})
        a2 = client.post("/patients/upsert-batch", json=[], headers={"CF-Connecting-IP": "198.51.100.1"})
        assert _remaining(a1) == 1 and _remaining(b1) == 1  # separate clients, separate buckets
        assert _remaining(a2) == 0  # same client shares its bucket
        missing = client.post("/patients/upsert-batch", json=[])  # header absent: falls back to remote address
        assert missing.status_code == 200
    finally:
        app.config["CLIENT_IP_HEADER"] = ""
