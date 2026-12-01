"""HTTP hardening applied to every response."""

from flask import Flask, Response, request

# The API serves JSON only: nothing may load, frame or execute from its responses.
API_CSP = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
# Swagger UI is an HTML page with an inline bootstrap script and bundled assets.
DOCS_CSP = (
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; "
    "img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
)
DOCS_PREFIXES = ("/docs", "/swaggerui")


def register_security_headers(app: Flask) -> None:
    @app.after_request
    def add_security_headers(response: Response) -> Response:
        headers = response.headers
        is_docs = request.path.startswith(DOCS_PREFIXES)
        headers.setdefault("Content-Security-Policy", DOCS_CSP if is_docs else API_CSP)
        headers.setdefault("X-Content-Type-Options", "nosniff")
        headers.setdefault("X-Frame-Options", "DENY")
        headers.setdefault("Referrer-Policy", "no-referrer")
        headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()")
        headers.setdefault("Cross-Origin-Opener-Policy", "same-origin")
        if request.path.startswith("/patients"):
            # Patient data must not be kept by browsers or shared caches.
            headers["Cache-Control"] = "no-store"
        if app.config["HSTS_ENABLED"]:
            headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
        return response
