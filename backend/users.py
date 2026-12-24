from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

import db
from auth import (
    ROLES,
    check_password,
    create_token,
    get_current_account,
    hash_password,
    public_user,
    validate_password,
)

router = APIRouter(prefix="/v2", tags=["users"])


USER_COLUMNS = "id, username, full_name, role, active, last_login_at, created_at"








class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=1, max_length=128)


def _decorate(row):
    row["role_label"] = ROLES.get(row["role"], row["role"])
    return row


def _get_user(cur, user_id):
    cur.execute(f"SELECT {USER_COLUMNS} FROM users WHERE id = %s", (user_id,))
    row = cur.fetchone()

    if row is None:
        raise HTTPException(status_code=404, detail="user_not_found")

    return row


def _active_admin_count(cur, exclude_id=None):
    cur.execute(
        "SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND active AND id <> %s",
        (exclude_id or 0,),
    )
    return cur.fetchone()["n"]


# ---------------------------------------------------------------- own account

@router.get("/me")
def me(account: dict = Depends(get_current_account)):
    return public_user(account)


@router.post("/me/password")
def change_own_password(data: PasswordChange, account: dict = Depends(get_current_account)):
    validate_password(data.new_password)

    with db.get_cursor() as cur:
        cur.execute("SELECT * FROM users WHERE id = %s", (account["id"],))
        user = cur.fetchone()

        if not check_password(data.current_password, user["password_hash"]):
            raise HTTPException(status_code=400, detail="current_password_wrong")

        cur.execute(
            """
            UPDATE users
            SET password_hash = %s, token_version = token_version + 1, updated_at = now()
            WHERE id = %s
            RETURNING *
            """,
            (hash_password(data.new_password), account["id"]),
        )
        user = cur.fetchone()

        db.audit(cur, account["username"], "password_change", "user", account["id"])

    return {"token": create_token(user), "user": public_user(user)}


# ---------------------------------------------------------------- user management
