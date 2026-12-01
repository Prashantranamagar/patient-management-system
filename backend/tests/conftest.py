import os
from pathlib import Path

import pytest
from flask_migrate import upgrade
from sqlalchemy import text

from app import create_app
from app.config import normalize_database_url
from app.extensions import db

MIGRATIONS_DIR = str(Path(__file__).resolve().parent.parent / "migrations")
DEFAULT_TEST_DATABASE_URL = "postgresql+psycopg://patients:patients@localhost:5433/patients_test"


@pytest.fixture(scope="session")
def app():
    database_url = normalize_database_url(
        os.environ.get("TEST_DATABASE_URL", DEFAULT_TEST_DATABASE_URL)
    )
    app = create_app(
        {
            "TESTING": True,
            "SQLALCHEMY_DATABASE_URI": database_url,
            # Limits stay active (so their wiring is exercised) but high enough not to trip.
            "RATELIMIT_STORAGE_URI": "memory://",
            "RATELIMIT_DEFAULT": "10000 per minute",
            "RATE_LIMIT_WRITE": "10000 per minute",
            "RATE_LIMIT_BATCH": "10000 per minute",
        }
    )
    # Start from an empty schema and build it with the real migrations, so the
    # suite also proves the migrations work. The app context is popped afterwards
    # so every test request gets its own context and database session.
    with app.app_context():
        with db.engine.begin() as conn:
            conn.execute(text("DROP SCHEMA public CASCADE"))
            conn.execute(text("CREATE SCHEMA public"))
        upgrade(directory=MIGRATIONS_DIR)
    return app


@pytest.fixture
def client(app):
    yield app.test_client()
    with app.app_context(), db.engine.begin() as conn:
        conn.execute(text("TRUNCATE patients RESTART IDENTITY"))
