import json
import time
from contextlib import contextmanager
from contextvars import ContextVar

import psycopg2
from psycopg2.extras import Json, RealDictCursor
from psycopg2.pool import ThreadedConnectionPool

import config

_pool = None

# IP address of the client making the request; set by the middleware in main.py.
request_ip = ContextVar("request_ip", default=None)


def init_pool(retries=30, delay=2):
    global _pool
    last_error = None

    for attempt in range(1, retries + 1):
        try:
            _pool = ThreadedConnectionPool(
                minconn=1,
                maxconn=20,
                host=config.DB_HOST,
                port=config.DB_PORT,
                dbname=config.DB_NAME,
                user=config.DB_USER,
                password=config.DB_PASSWORD,
            )
            print("[db] Connection pool ready", flush=True)
            return
        except psycopg2.OperationalError as e:
            last_error = e
            print(
                f"[db] Connection attempt {attempt}/{retries} failed: {e}",
                flush=True,
            )
            time.sleep(delay)

    raise RuntimeError("Could not connect to the database") from last_error


def close_pool():
    if _pool is not None:
        _pool.closeall()


@contextmanager
def get_cursor():
    conn = _pool.getconn()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            yield cur
        conn.commit()
    except Exception:
        try:
            conn.rollback()
        except Exception:
            pass
        raise
    finally:
        _pool.putconn(conn, close=bool(conn.closed))


def _dumps(value):
    return json.dumps(value, default=str, ensure_ascii=False)


def audit(cur, username, action, entity, entity_id=None, details=None):
    cur.execute(
        """
        INSERT INTO audit_log (username, action, entity, entity_id, details, ip)
        VALUES (%s, %s, %s, %s, %s, %s)
        """,
        (
            username,
            action,
            entity,
            entity_id,
            Json(details or {}, dumps=_dumps),
            request_ip.get(),
        ),
    )


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS controls (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT '',
    reference TEXT NOT NULL DEFAULT '',
    frequency TEXT NOT NULL CHECK (
        frequency IN ('daily', 'weekly', 'monthly', 'quarterly', 'semiannual', 'annual')
    ),
    responsible TEXT NOT NULL DEFAULT '',
    start_date DATE NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tasks (
    id SERIAL PRIMARY KEY,
    control_id INTEGER NOT NULL REFERENCES controls(id) ON DELETE CASCADE,
    period_start DATE NOT NULL,
    period_end DATE NOT NULL,
    due_date DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done', 'na')),
    completed_at TIMESTAMPTZ,
    completed_by TEXT,
    note TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (control_id, period_start)
);

CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks (due_date);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks (status);

CREATE TABLE IF NOT EXISTS audit_log (
    id SERIAL PRIMARY KEY,
    at TIMESTAMPTZ NOT NULL DEFAULT now(),
    username TEXT NOT NULL,
    action TEXT NOT NULL,
    entity TEXT NOT NULL,
    entity_id INTEGER,
    details JSONB NOT NULL DEFAULT '{}'::jsonb
);

ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS ip TEXT;

CREATE INDEX IF NOT EXISTS idx_audit_log_at ON audit_log (at DESC);

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'editor', 'operator', 'viewer')),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    token_version INTEGER NOT NULL DEFAULT 1,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    updated_by TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_log_login ON audit_log (action, lower(username), at DESC);

"""


def _has_column(cur, table, column):
    cur.execute(
        """
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = %s AND column_name = %s
        """,
        (table, column),
    )
    return cur.fetchone() is not None


def _migrate(cur):
    """Small in-place upgrades for databases created by older versions."""

    # 1.2.0: the ISO-specific column became a general reference field.
    if _has_column(cur, "controls", "iso_ref") and not _has_column(cur, "controls", "reference"):
        print("[db] Renaming controls.iso_ref to controls.reference", flush=True)
        cur.execute("ALTER TABLE controls RENAME COLUMN iso_ref TO reference")


def init_db():
    with get_cursor() as cur:
        cur.execute("SELECT pg_advisory_xact_lock(20261020)")
        _migrate(cur)
        cur.execute(SCHEMA_SQL)

    print("[db] Schema ready", flush=True)
