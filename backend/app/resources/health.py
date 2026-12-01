"""Liveness and readiness probes for orchestrators and load balancers."""

from flask import current_app
from flask_restx import Namespace, Resource, fields
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.extensions import db, limiter

ns = Namespace("health", description="Service health probes (not rate limited)")

health_model = ns.model("Health", {"status": fields.String(example="ok")})
liveness_model = ns.inherit(
    "Liveness",
    health_model,
    {"release": fields.String(example="3fd18c77f0c9", description="Build version (commit SHA when deployed)")},
)


@ns.route("")
class Liveness(Resource):
    decorators = [limiter.exempt]

    @ns.response(200, "The process is up", liveness_model)
    def get(self):
        return {"status": "ok", "release": current_app.config["RELEASE"]}


@ns.route("/ready")
class Readiness(Resource):
    decorators = [limiter.exempt]

    @ns.response(200, "The database is reachable", health_model)
    @ns.response(503, "The database is unreachable", health_model)
    def get(self):
        try:
            db.session.execute(text("SELECT 1"))
        except SQLAlchemyError:
            return {"status": "database unavailable"}, 503
        return {"status": "ok"}
