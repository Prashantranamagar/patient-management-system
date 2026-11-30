from datetime import UTC, datetime


def utcnow() -> datetime:
    """Current time as naive UTC, second precision (the API's storage convention)."""
    return datetime.now(UTC).replace(tzinfo=None, microsecond=0)
