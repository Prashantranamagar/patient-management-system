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


def env_bool(name: str, default: bool) -> bool:
    raw = os.environ.get(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


class Config:
    SQLALCHEMY_DATABASE_URI = normalize_database_url(
        os.environ.get("DATABASE_URL", DEFAULT_DATABASE_URL)
    )
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    # Drop dead pooled connections (database restarts, idle timeouts on hosted Postgres).
    SQLALCHEMY_ENGINE_OPTIONS = {"pool_pre_ping": True}

    CORS_ORIGINS = parse_origins(os.environ.get("CORS_ORIGINS", "http://localhost:4200"))

    # Request limits: oversized bodies get 413 before any parsing.
    MAX_CONTENT_LENGTH = int(os.environ.get("MAX_CONTENT_LENGTH", 1024 * 1024))
    MAX_BATCH_ITEMS = int(os.environ.get("MAX_BATCH_ITEMS", 500))

    # Number of reverse proxies in front of the app whose X-Forwarded-* headers are trusted.
    # Needed so rate limits key on the real client IP. 0 = trust none (direct exposure).
    TRUSTED_PROXY_COUNT = int(os.environ.get("TRUSTED_PROXY_COUNT", 0))
    # Header set by an edge proxy with the real client IP, overwriting any client-sent value
    # (for example CF-Connecting-IP on Render, which sits behind Cloudflare). Only set this when
    # every request reaches the app through that proxy; otherwise clients could forge it.
    CLIENT_IP_HEADER = os.environ.get("CLIENT_IP_HEADER", "").strip()

    # Rate limiting (Flask-Limiter). Use Redis in production so all workers share counters.
    RATELIMIT_ENABLED = env_bool("RATELIMIT_ENABLED", True)
    RATELIMIT_STORAGE_URI = os.environ.get("RATELIMIT_STORAGE_URI", "memory://")
    RATELIMIT_STRATEGY = "moving-window"
    RATELIMIT_HEADERS_ENABLED = True
    RATELIMIT_KEY_PREFIX = "patient-api"
    # If Redis is unreachable, keep limiting per process instead of failing requests.
    RATELIMIT_IN_MEMORY_FALLBACK_ENABLED = True
    RATELIMIT_DEFAULT = os.environ.get("RATE_LIMIT_DEFAULT", "300 per minute")
    RATE_LIMIT_WRITE = os.environ.get("RATE_LIMIT_WRITE", "60 per minute")
    RATE_LIMIT_BATCH = os.environ.get("RATE_LIMIT_BATCH", "10 per minute")

    # Swagger UI at /docs. The task requires it; it can be switched off for hardened deployments.
    SWAGGER_ENABLED = env_bool("SWAGGER_ENABLED", True)
    # Only enable behind HTTPS: browsers then refuse plain HTTP to this host.
    HSTS_ENABLED = env_bool("HSTS_ENABLED", False)

    # Version of the running build (the commit SHA in deployed images). Reported by GET /health
    # so the deploy pipeline can tell the new release from the old one.
    RELEASE = os.environ.get("RELEASE", "dev")

    # Flask-RESTX: no "did you mean" hint appended to 404 messages, no field masks in Swagger.
    RESTX_ERROR_404_HELP = False
    RESTX_MASK_SWAGGER = False
