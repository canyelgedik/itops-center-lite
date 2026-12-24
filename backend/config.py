import os
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


def _required(name: str) -> str:
    value = os.getenv(name)
    if not value:
        raise RuntimeError(f"Missing environment variable: {name} (check .env and docker-compose.yml)")
    return value


def _bool(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None or value.strip() == "":
        return default
    return value.strip().lower() in ("1", "true", "yes", "y", "on")


DB_HOST = os.getenv("DB_HOST", "postgres")
DB_PORT = int(os.getenv("DB_PORT", "5432"))
DB_NAME = os.getenv("DB_NAME", "itops")
DB_USER = os.getenv("DB_USER", "itops")
DB_PASSWORD = _required("DB_PASSWORD")

SECRET_KEY = _required("SECRET_KEY")
if len(SECRET_KEY) < 32:
    raise RuntimeError("SECRET_KEY must be at least 32 characters long (install.sh generates one)")
ALGORITHM = "HS256"

# Only used once, to create the first administrator while the users table is empty.
APP_USERNAME = os.getenv("APP_USERNAME", "admin")
APP_PASSWORD = os.getenv("APP_PASSWORD", "")

# All due dates and "today" are calculated in this time zone (IANA name, e.g. Europe/Berlin).
APP_TIMEZONE = os.getenv("APP_TIMEZONE", "UTC").strip() or "UTC"

try:
    LOCAL_TZ = ZoneInfo(APP_TIMEZONE)
except ZoneInfoNotFoundError as e:
    raise RuntimeError(f"Unknown APP_TIMEZONE: {APP_TIMEZONE} (use an IANA name such as Europe/London)") from e

SUPPORTED_LANGUAGES = ("en", "tr")

DEFAULT_LANGUAGE = os.getenv("DEFAULT_LANGUAGE", "en").strip().lower()
if DEFAULT_LANGUAGE not in SUPPORTED_LANGUAGES:
    DEFAULT_LANGUAGE = "en"

# Create a starter set of example IT controls on first start (empty database only).
SEED_SAMPLE_DATA = _bool("SEED_SAMPLE_DATA", True)

# Interactive API documentation (/api/docs). Off by default: it lists every endpoint publicly.
API_DOCS = _bool("API_DOCS", False)
