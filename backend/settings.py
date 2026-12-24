import time

from psycopg2.extras import Json

import config
import db
from version import APP_VERSION  # noqa: F401  (re-exported for settings_api)

DEFAULTS = {
    "org_name": "IT Ops Center",
    "org_subtitle": "",
    "default_language": config.DEFAULT_LANGUAGE,
    "due_soon_days": 7,
    "lookahead_months": 3,
    "rate_good": 90,
    "rate_warn": 70,
    "token_hours": 12,
    "lockout_attempts": 5,
    "lockout_minutes": 15,
}

# Settings that can be read without signing in (no secrets).
PUBLIC_KEYS = ("org_name", "org_subtitle", "default_language", "due_soon_days", "rate_good", "rate_warn")

_TTL_SECONDS = 30
_cache = {"values": None, "at": 0.0}


def load(cur) -> dict:
    cur.execute("SELECT key, value FROM settings")
    stored = {row["key"]: row["value"] for row in cur.fetchall()}
    return {key: stored.get(key, default) for key, default in DEFAULTS.items()}


def current() -> dict:
    now = time.monotonic()

    if _cache["values"] is None or now - _cache["at"] > _TTL_SECONDS:
        with db.get_cursor() as cur:
            _cache["values"] = load(cur)
        _cache["at"] = now

    return _cache["values"]


def invalidate():
    _cache["values"] = None


def get_flag(cur, key: str):
    cur.execute("SELECT value FROM settings WHERE key = %s", (key,))
    row = cur.fetchone()
    return row["value"] if row else None


def save(cur, changes: dict, username: str):
    for key, value in changes.items():
        cur.execute(
            """
            INSERT INTO settings (key, value, updated_by)
            VALUES (%s, %s, %s)
            ON CONFLICT (key) DO UPDATE
            SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()
            """,
            (key, Json(value), username),
        )
