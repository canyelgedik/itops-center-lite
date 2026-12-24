import time
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

import config
import db
import settings
from version import EDITION, LITE_MAX_CONTROLS, PRO_URL
from auth import get_current_account, public_user, require_admin
from scheduling import today_local

router = APIRouter(tags=["settings"])

_STARTED_AT = time.time()

TEXT_KEYS = ("org_name", "org_subtitle")


class SettingsUpdate(BaseModel):
    org_name: Optional[str] = Field(default=None, max_length=60)
    org_subtitle: Optional[str] = Field(default=None, max_length=80)
    default_language: Optional[Literal["en", "tr"]] = None
    due_soon_days: Optional[int] = Field(default=None, ge=1, le=60)
    lookahead_months: Optional[int] = Field(default=None, ge=1, le=12)
    rate_good: Optional[int] = Field(default=None, ge=1, le=100)
    rate_warn: Optional[int] = Field(default=None, ge=0, le=99)
    token_hours: Optional[int] = Field(default=None, ge=1, le=72)
    lockout_attempts: Optional[int] = Field(default=None, ge=0, le=20)
    lockout_minutes: Optional[int] = Field(default=None, ge=1, le=240)


class ProfileUpdate(BaseModel):
    full_name: str = Field(max_length=100)


# ---------------------------------------------------------------- public

@router.get("/settings/public")
def public_settings():
    values = settings.current()
    result = {key: values[key] for key in settings.PUBLIC_KEYS}
    result["app_version"] = settings.APP_VERSION
    result["edition"] = EDITION
    result["max_controls"] = LITE_MAX_CONTROLS
    result["pro_url"] = PRO_URL
    return result


# ---------------------------------------------------------------- admin settings

@router.get("/v2/settings")
def get_settings(admin: str = Depends(require_admin)):
    with db.get_cursor() as cur:
        values = settings.load(cur)

    return {"values": values, "defaults": settings.DEFAULTS}


@router.put("/v2/settings")
def update_settings(data: SettingsUpdate, admin: str = Depends(require_admin)):
    changes = data.model_dump(exclude_unset=True)

    if not changes or any(v is None for v in changes.values()):
        raise HTTPException(status_code=400, detail="nothing_to_update")

    for key in TEXT_KEYS:
        if key in changes:
            changes[key] = changes[key].strip()

    if "org_name" in changes and not changes["org_name"]:
        raise HTTPException(status_code=400, detail="org_name_required")

    with db.get_cursor() as cur:
        old = settings.load(cur)
        merged = {**old, **changes}

        if merged["rate_warn"] >= merged["rate_good"]:
            raise HTTPException(status_code=400, detail="rate_thresholds_invalid")

        changed = {k: v for k, v in changes.items() if old.get(k) != v}

        if changed:
            settings.save(cur, changed, admin)
            db.audit(cur, admin, "settings_update", "settings", None, {
                k: {"old": old.get(k), "new": v} for k, v in changed.items()
            })

    settings.invalidate()
    return {"values": merged}


@router.get("/v2/system")
def system_info(admin: str = Depends(require_admin)):
    with db.get_cursor() as cur:
        cur.execute(
            """
            SELECT
                (SELECT COUNT(*) FROM users WHERE active) AS users_active,
                (SELECT COUNT(*) FROM users) AS users_total,
                (SELECT COUNT(*) FROM controls WHERE active) AS controls_active,
                (SELECT COUNT(*) FROM controls) AS controls_total,
                (SELECT COUNT(*) FROM tasks) AS tasks_total,
                (SELECT COUNT(*) FROM audit_log) AS audit_total,
                pg_size_pretty(pg_database_size(current_database())) AS db_size,
                current_setting('server_version') AS pg_version,
                now() AS db_time
            """
        )
        info = cur.fetchone()

    info["app_version"] = settings.APP_VERSION
    info["today"] = today_local()
    info["timezone"] = config.APP_TIMEZONE
    info["uptime_seconds"] = int(time.time() - _STARTED_AT)
    return info


# ---------------------------------------------------------------- my profile

@router.put("/v2/me")
def update_profile(data: ProfileUpdate, account: dict = Depends(get_current_account)):
    full_name = data.full_name.strip()

    with db.get_cursor() as cur:
        cur.execute(
            "UPDATE users SET full_name = %s, updated_at = now() WHERE id = %s RETURNING *",
            (full_name, account["id"]),
        )
        user = cur.fetchone()

        if account["full_name"] != full_name:
            db.audit(cur, account["username"], "profile_update", "user", account["id"], {
                "full_name": {"old": account["full_name"], "new": full_name},
            })

    return public_user(user)


@router.get("/v2/me/logins")
def my_logins(account: dict = Depends(get_current_account)):
    with db.get_cursor() as cur:
        cur.execute(
            """
            SELECT at, action, ip
            FROM audit_log
            WHERE lower(username) = %s
              AND action IN ('login', 'login_failed', 'login_blocked')
            ORDER BY at DESC
            LIMIT 10
            """,
            (account["username"],),
        )
        return cur.fetchall()
