class ServiceError(Exception):
    """Base class for errors the API layer translates into HTTP responses."""


class NotFoundError(ServiceError):
    def __init__(self, message: str = "not found") -> None:
        super().__init__(message)
        self.message = message


class ValidationFailed(ServiceError):
    def __init__(self, errors: dict[str, str], message: str = "Validation failed") -> None:
        self.errors = errors
        self.message = message
        details = "; ".join(f"{field}: {msg}" for field, msg in errors.items())
        super().__init__(f"{message}: {details}" if details else message)
