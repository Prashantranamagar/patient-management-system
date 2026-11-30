from typing import Any

from flask import Flask
from flask_cors import CORS
from flask_restx import Api
from werkzeug.exceptions import HTTPException

from app.config import Config
from app.extensions import db, migrate
from app.services.errors import NotFoundError, ValidationFailed


def create_app(overrides: dict[str, Any] | None = None) -> Flask:
    app = Flask(__name__)
    app.config.from_object(Config)
    if overrides:
        app.config.update(overrides)

    db.init_app(app)
    migrate.init_app(app, db)
    CORS(app, origins=app.config["CORS_ORIGINS"])

    api = Api(
        app,
        version="1.0",
        title="Patient Management API",
        description="Patients with a status computed by the server's status rules.",
        doc="/docs",
        catch_all_404s=True,
    )
    _register_error_handlers(api)

    from app.resources.patients import ns as patients_ns

    api.add_namespace(patients_ns, path="/patients")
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
        return {"message": error.description or error.name}, error.code or 500
