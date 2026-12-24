from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from pydantic import BaseModel, Field

import config
import db
import seed
import settings
from api_v2 import router as v2_router
from auth import authenticate, bootstrap_admin, create_token, public_user
from settings_api import router as settings_router
from users import router as users_router
from version import APP_VERSION


@asynccontextmanager
async def lifespan(app: FastAPI):
    db.init_pool()
    db.init_db()
    bootstrap_admin()
    seed.seed_sample_controls()
    yield
    db.close_pool()


app = FastAPI(
    title="IT Ops Center API",
    version=APP_VERSION,
    lifespan=lifespan,
    docs_url="/docs" if config.API_DOCS else None,
    redoc_url=None,
    openapi_url="/openapi.json" if config.API_DOCS else None,
)


@app.middleware("http")
async def remember_client_ip(request: Request, call_next):
    ip = request.headers.get("x-real-ip") or (request.client.host if request.client else None)
    token = db.request_ip.set(ip)
    try:
        return await call_next(request)
    finally:
        db.request_ip.reset(token)


class LoginData(BaseModel):
    username: str = Field(max_length=100)
    password: str = Field(max_length=200)


def _recent_failures(cur, username: str, minutes: int) -> int:
    """Failed attempts within the lockout window since the last successful login."""

    cur.execute(
        """
        SELECT COUNT(*) AS n
        FROM audit_log
        WHERE action = 'login_failed'
          AND lower(username) = lower(%s)
          AND at > now() - make_interval(mins => %s)
          AND at > COALESCE(
              (SELECT MAX(at) FROM audit_log
                WHERE action = 'login' AND lower(username) = lower(%s)),
              '-infinity'::timestamptz
          )
        """,
        (username, minutes, username),
    )
    return cur.fetchone()["n"]


@app.post("/login")
def login(data: LoginData):
    attempted = data.username.strip()[:100]
    cfg = settings.current()
    blocked = False
    user = None

    with db.get_cursor() as cur:
        if cfg["lockout_attempts"] > 0 and (
            _recent_failures(cur, attempted, cfg["lockout_minutes"]) >= cfg["lockout_attempts"]
        ):
            blocked = True
            db.audit(cur, attempted, "login_blocked", "session")
        else:
            user = authenticate(cur, data.username, data.password)

            if user is None:
                db.audit(cur, attempted, "login_failed", "session")
            else:
                cur.execute("UPDATE users SET last_login_at = now() WHERE id = %s", (user["id"],))
                db.audit(cur, user["username"], "login", "session")

    if blocked:
        raise HTTPException(
            status_code=429,
            detail={"code": "too_many_attempts", "minutes": cfg["lockout_minutes"]},
        )

    if user is None:
        raise HTTPException(status_code=401, detail="invalid_credentials")

    return {"token": create_token(user), "user": public_user(user)}


@app.get("/health")
def health():
    with db.get_cursor() as cur:
        cur.execute("SELECT 1 AS ok")
        cur.fetchone()

    return {"status": "ok"}


app.include_router(v2_router)
app.include_router(users_router)
app.include_router(settings_router)
