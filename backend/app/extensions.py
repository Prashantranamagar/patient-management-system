from flask import current_app, request
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from flask_migrate import Migrate
from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()
migrate = Migrate()


def client_ip() -> str:
    """Rate-limit key: the client's IP address.

    Behind an edge proxy that overwrites a client-IP header (CLIENT_IP_HEADER, for example
    Cloudflare's CF-Connecting-IP on Render), that header is the trustworthy source. Otherwise the
    remote address is used, which ProxyFix (TRUSTED_PROXY_COUNT) already resolved from
    X-Forwarded-For.
    """
    header = current_app.config["CLIENT_IP_HEADER"]
    if header:
        value = request.headers.get(header, "").strip()
        if value:
            return value
    return get_remote_address()


# Settings come from RATELIMIT_* config keys (see app.config.Config).
limiter = Limiter(key_func=client_ip)


def write_limit() -> str:
    return current_app.config["RATE_LIMIT_WRITE"]


def batch_limit() -> str:
    return current_app.config["RATE_LIMIT_BATCH"]
