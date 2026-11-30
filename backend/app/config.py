import os

from dotenv import load_dotenv

load_dotenv()

DEFAULT_DATABASE_URL = "postgresql+psycopg://patients:patients@localhost:5433/patients"


def normalize_database_url(url: str) -> str:
    """Point plain postgres URLs (as issued by most hosts) at the psycopg 3 driver."""
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


def parse_origins(raw: str) -> list[str]:
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


class Config:
    SQLALCHEMY_DATABASE_URI = normalize_database_url(
        os.environ.get("DATABASE_URL", DEFAULT_DATABASE_URL)
    )
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    CORS_ORIGINS = parse_origins(os.environ.get("CORS_ORIGINS", "http://localhost:4200"))
    # Flask-RESTX: no "did you mean" hint appended to 404 messages, no field masks in Swagger.
    RESTX_ERROR_404_HELP = False
    RESTX_MASK_SWAGGER = False
