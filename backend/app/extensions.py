from flask import current_app
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from flask_migrate import Migrate
from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()
migrate = Migrate()
# Settings come from RATELIMIT_* config keys (see app.config.Config).
limiter = Limiter(key_func=get_remote_address)


def write_limit() -> str:
    return current_app.config["RATE_LIMIT_WRITE"]


def batch_limit() -> str:
    return current_app.config["RATE_LIMIT_BATCH"]
