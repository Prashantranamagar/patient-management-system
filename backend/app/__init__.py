import logging
from typing import Any

from flask import Flask
from flask_cors import CORS
from flask_restx import Api
from werkzeug.exceptions import HTTPException
from werkzeug.middleware.proxy_fix import ProxyFix

from app.config import Config
from app.extensions import db, limiter, migrate
from app.security import register_security_headers
from app.seed import register_seed_command
from app.services.errors import NotFoundError, ValidationFailed

logger = logging.getLogger(__name__)

RATE_LIMIT_HEADERS = ["Retry-After", "X-RateLimit-Limit", "X-RateLimit-Remaining", "X-RateLimit-Reset"]


def create_app(overrides: dict[str, Any] | None = None) -> Flask:
    app = Flask(__name__)
    app.config.from_object(Config)
    if overrides:
        app.config.update(overrides)

    proxies = app.config["TRUSTED_PROXY_COUNT"]
    if proxies > 0:
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=proxies, x_proto=proxies)  # type: ignore[method-assign]

    db.init_app(app)
    migrate.init_app(app, db)
    limiter.init_app(app)
    CORS(
        app,
        origins=app.config["CORS_ORIGINS"],
        methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type"],
        expose_headers=RATE_LIMIT_HEADERS,
        max_age=600,
    )
    register_security_headers(app)
    register_seed_command(app)

    api = Api(
        app,
        version="1.0",
        title="Patient Management API",
        description="Patients with a status computed by the server's status rules.",
        doc="/docs" if app.config["SWAGGER_ENABLED"] else False,
        catch_all_404s=True,
    )
    _register_error_handlers(api)

    from app.resources.health import ns as health_ns
    from app.resources.patients import ns as patients_ns

    api.add_namespace(patients_ns, path="/patients")
    api.add_namespace(health_ns, path="/health")
    return app


def _register_error_handlers(api: Api) -> None:
    @api.errorhandler(ValidationFailed)
    def handle_validation(error: ValidationFailed):
        body: dict[str, Any] = {"message": error.message}
        if error.errors:
            body["errors"] = error.errors
        return body, 400

    @api.errorhandler(NotFoundError)
    def handle_not_found(error: NotFoundError):
        return {"message": error.message}, 404

    @api.errorhandler(HTTPException)
    def handle_http(error: HTTPException):
        # Covers 404/405/413/429 etc. Rate-limit headers are added by Flask-Limiter afterwards.
        return {"message": error.description or error.name}, error.code or 500

    @api.errorhandler(Exception)
    def handle_unexpected(error: Exception):
        # Never leak internals (stack traces, SQL) to clients; log them instead.
        logger.exception("Unhandled error", exc_info=error)
        return {"message": "Internal server error"}, 500
