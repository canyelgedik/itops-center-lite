from datetime import datetime, timedelta, timezone

import bcrypt
from fastapi import Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer
import jwt

import config
import db
import settings

ROLES = {
    "admin": "Administrator",
    "editor": "Editor",
    "operator": "Operator",
    "viewer": "Viewer",
}

ROLE_RANK = {"viewer": 1, "operator": 2, "editor": 3, "admin": 4}

PASSWORD_MIN = 8
PASSWORD_MAX_BYTES = 72

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="login")

# Spend the same time on unknown usernames so they cannot be told apart by timing
_DUMMY_HASH = bcrypt.hashpw(b"dummy-password-for-timing", bcrypt.gensalt()).decode("utf-8")


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def check_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False


def validate_password(password: str):
    if len(password) < PASSWORD_MIN:
        raise HTTPException(status_code=400, detail="password_too_short")
    if len(password.encode("utf-8")) > PASSWORD_MAX_BYTES:
        raise HTTPException(status_code=400, detail="password_too_long")


def normalize_username(username: str) -> str:
    return username.strip().lower()


def authenticate(cur, username: str, password: str):
    cur.execute("SELECT * FROM users WHERE username = %s", (normalize_username(username),))
    user = cur.fetchone()

    if user is None:
        check_password(password, _DUMMY_HASH)
        return None

    if not user["active"]:
        return None

    if not check_password(password, user["password_hash"]):
        return None

    return user


def create_token(user) -> str:
    now = datetime.now(timezone.utc)
    return jwt.encode(
        {
            "sub": user["username"],
            "uid": user["id"],
            "ver": user["token_version"],
            "iat": now,
            "exp": now + timedelta(hours=settings.current()["token_hours"]),
        },
        config.SECRET_KEY,
        algorithm=config.ALGORITHM,
    )


def public_user(user) -> dict:
    return {
        "id": user["id"],
        "username": user["username"],
        "full_name": user["full_name"],
        "role": user["role"],
        "role_label": ROLES.get(user["role"], user["role"]),
    }


def get_current_account(token: str = Depends(oauth2_scheme)) -> dict:
    try:
        payload = jwt.decode(
            token,
            config.SECRET_KEY,
            algorithms=[config.ALGORITHM],
            options={"require": ["exp", "iat"]},
        )
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="session_invalid")

    uid = payload.get("uid")

    if not isinstance(uid, int):
        raise HTTPException(status_code=401, detail="session_invalid")

    with db.get_cursor() as cur:
        cur.execute(
            "SELECT id, username, full_name, role, active, token_version FROM users WHERE id = %s",
            (uid,),
        )
        user = cur.fetchone()

    if user is None or not user["active"] or user["token_version"] != payload.get("ver"):
        raise HTTPException(status_code=401, detail="session_invalid")

    return user


def get_current_user(account: dict = Depends(get_current_account)) -> str:
    return account["username"]


def _require(min_role: str):
    def dependency(account: dict = Depends(get_current_account)) -> str:
        if ROLE_RANK.get(account["role"], 0) < ROLE_RANK[min_role]:
            raise HTTPException(status_code=403, detail="forbidden")
        return account["username"]

    return dependency


require_operator = _require("operator")
require_editor = _require("editor")
require_admin = _require("admin")


def bootstrap_admin():
    """Creates the first administrator from .env while the users table is empty."""

    with db.get_cursor() as cur:
        cur.execute("SELECT COUNT(*) AS n FROM users")

        if cur.fetchone()["n"] > 0:
            return

        if not config.APP_PASSWORD:
            raise RuntimeError("No users yet: set APP_PASSWORD in .env to create the first administrator")

        if len(config.APP_PASSWORD) < PASSWORD_MIN:
            raise RuntimeError(f"APP_PASSWORD must be at least {PASSWORD_MIN} characters")

        if len(config.APP_PASSWORD.encode("utf-8")) > PASSWORD_MAX_BYTES:
            raise RuntimeError(f"APP_PASSWORD must be at most {PASSWORD_MAX_BYTES} bytes")

        username = normalize_username(config.APP_USERNAME)

        cur.execute(
            """
            INSERT INTO users (username, full_name, password_hash, role)
            VALUES (%s, %s, %s, 'admin')
            """,
            (username, "Administrator", hash_password(config.APP_PASSWORD)),
        )

        db.audit(cur, "system", "bootstrap_admin", "user", None, {"username": username})

    print(f"[auth] First administrator created: {username}", flush=True)
