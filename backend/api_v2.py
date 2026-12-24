from datetime import date
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

import db
import settings
from version import LITE_MAX_CONTROLS
from auth import get_current_user, require_editor, require_operator
from scheduling import (
    FREQUENCY_LABELS,
    STATE_LABELS,
    add_months,
    generate_tasks,
    month_end,
    task_state,
    today_local,
)

router = APIRouter(prefix="/v2", tags=["v2"])

Frequency = Literal["daily", "weekly", "monthly", "quarterly", "semiannual", "annual"]

StateFilter = Literal["open", "overdue", "due_soon", "pending", "planned", "done", "na"]

OPEN_STATES = ("overdue", "due_soon", "pending")

# Start dates far in the past would create thousands of tasks in one request.
START_DATE_MAX_YEARS_BACK = 5
START_DATE_MAX_YEARS_AHEAD = 5


def _check_start_date(start: date):
    today = today_local()
    earliest = today.replace(year=today.year - START_DATE_MAX_YEARS_BACK, day=1)
    latest = today.replace(year=today.year + START_DATE_MAX_YEARS_AHEAD, day=1)
    if not earliest <= start <= latest:
        raise HTTPException(status_code=400, detail="start_date_out_of_range")


TEXT_FIELDS = ("title", "description", "category", "reference", "responsible")

TASK_SELECT = """
    SELECT
        t.id, t.control_id, t.period_start, t.period_end, t.due_date,
        t.status, t.completed_at, t.completed_by, t.note,
        c.title, c.category, c.reference, c.frequency, c.responsible,
        c.active AS control_active
    FROM tasks t
    JOIN controls c ON c.id = t.control_id
"""


class ControlCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=2000)
    category: str = Field(default="", max_length=100)
    reference: str = Field(default="", max_length=50)
    frequency: Frequency
    responsible: str = Field(default="", max_length=100)
    start_date: Optional[date] = None


class ControlUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    description: Optional[str] = Field(default=None, max_length=2000)
    category: Optional[str] = Field(default=None, max_length=100)
    reference: Optional[str] = Field(default=None, max_length=50)
    frequency: Optional[Frequency] = None
    responsible: Optional[str] = Field(default=None, max_length=100)
    start_date: Optional[date] = None
    active: Optional[bool] = None


class TaskNote(BaseModel):
    note: str = Field(default="", max_length=2000)


def _decorate_control(row):
    row["frequency_label"] = FREQUENCY_LABELS.get(row["frequency"], row["frequency"])
    return row


def _decorate_task(row, today):
    row["state"] = task_state(row["status"], row["period_start"], row["due_date"], today)
    row["state_label"] = STATE_LABELS[row["state"]]
    row["frequency_label"] = FREQUENCY_LABELS.get(row["frequency"], row["frequency"])
    return row


def _get_control(cur, control_id):
    cur.execute("SELECT * FROM controls WHERE id = %s", (control_id,))
    row = cur.fetchone()

    if row is None:
        raise HTTPException(status_code=404, detail="control_not_found")

    return row


def _get_task(cur, task_id):
    cur.execute(TASK_SELECT + " WHERE t.id = %s", (task_id,))
    row = cur.fetchone()

    if row is None:
        raise HTTPException(status_code=404, detail="task_not_found")

    return row


def _rate(items):
    done = sum(1 for t in items if t["state"] == "done")
    na = sum(1 for t in items if t["state"] == "na")
    base = len(items) - na
    return round(done * 100 / base, 1) if base else None


# ---------------------------------------------------------------- meta

@router.get("/meta")
def meta(user: str = Depends(get_current_user)):
    return {
        "today": today_local(),
        "user": user,
        "frequencies": [{"value": k, "label": v} for k, v in FREQUENCY_LABELS.items()],
        "states": [{"value": k, "label": v} for k, v in STATE_LABELS.items()],
        "due_soon_days": settings.current()["due_soon_days"],
    }


# ---------------------------------------------------------------- controls

@router.get("/controls")
def list_controls(
    include_inactive: bool = False,
    user: str = Depends(get_current_user),
):
    today = today_local()

    with db.get_cursor() as cur:
        generate_tasks(cur)

        cur.execute(
            """
            SELECT
                c.*,
                (SELECT MIN(t.due_date) FROM tasks t
                  WHERE t.control_id = c.id AND t.status = 'pending'
                    AND t.period_start <= %(today)s) AS next_due,
                (SELECT COUNT(*) FROM tasks t
                  WHERE t.control_id = c.id AND t.status = 'pending'
                    AND t.due_date < %(today)s) AS overdue_count,
                (SELECT MAX(t.completed_at) FROM tasks t
                  WHERE t.control_id = c.id AND t.status = 'done') AS last_completed_at
            FROM controls c
            WHERE %(all)s OR c.active
            ORDER BY c.active DESC, c.title
            """,
            {"today": today, "all": include_inactive},
        )
        rows = cur.fetchall()

    return [_decorate_control(r) for r in rows]


@router.post("/controls")
def create_control(data: ControlCreate, user: str = Depends(require_editor)):
    title = data.title.strip()

    if not title:
        raise HTTPException(status_code=400, detail="title_required")

    start = data.start_date or today_local()
    _check_start_date(start)

    with db.get_cursor() as cur:
        cur.execute("SELECT count(*) AS n FROM controls WHERE active")
        if cur.fetchone()["n"] >= LITE_MAX_CONTROLS:
            raise HTTPException(status_code=403, detail="lite_control_limit")

        cur.execute(
            """
            INSERT INTO controls
                (title, description, category, reference, frequency, responsible, start_date)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            RETURNING *
            """,
            (
                title,
                data.description.strip(),
                data.category.strip(),
                data.reference.strip(),
                data.frequency,
                data.responsible.strip(),
                start,
            ),
        )
        control = cur.fetchone()

        created = generate_tasks(cur, [control["id"]])

        db.audit(cur, user, "create", "control", control["id"], {
            "title": title,
            "frequency": data.frequency,
            "start_date": start,
        })

    control = _decorate_control(control)
    control["tasks_created"] = created
    return control


@router.get("/controls/{control_id}")
def get_control(control_id: int, user: str = Depends(get_current_user)):
    today = today_local()

    with db.get_cursor() as cur:
        control = _get_control(cur, control_id)
        generate_tasks(cur, [control_id])
        cur.execute(
            TASK_SELECT + " WHERE t.control_id = %s ORDER BY t.period_start",
            (control_id,),
        )
        tasks = cur.fetchall()

    result = _decorate_control(control)
    result["tasks"] = [_decorate_task(t, today) for t in tasks]
    return result


@router.put("/controls/{control_id}")
def update_control(
    control_id: int,
    data: ControlUpdate,
    user: str = Depends(require_editor),
):
    changes = data.model_dump(exclude_unset=True)

    if not changes:
        raise HTTPException(status_code=400, detail="nothing_to_update")

    if any(v is None for v in changes.values()):
        raise HTTPException(status_code=400, detail="null_not_allowed")

    for field in TEXT_FIELDS:
        if field in changes:
            changes[field] = changes[field].strip()

    if "title" in changes and not changes["title"]:
        raise HTTPException(status_code=400, detail="title_required")

    if "start_date" in changes:
        _check_start_date(changes["start_date"])

    today = today_local()

    with db.get_cursor() as cur:
        old = _get_control(cur, control_id)

        changed = {k: v for k, v in changes.items() if old[k] != v}

        if not changed:
            return _decorate_control(old)

        if changed.get("active") is True:
            cur.execute("SELECT count(*) AS n FROM controls WHERE active")
            if cur.fetchone()["n"] >= LITE_MAX_CONTROLS:
                raise HTTPException(status_code=403, detail="lite_control_limit")

        # Column names come from the Pydantic model; free-form keys from the client are never accepted.
        set_sql = ", ".join(f"{k} = %s" for k in changed)

        cur.execute(
            f"UPDATE controls SET {set_sql}, updated_at = now() WHERE id = %s RETURNING *",
            (*changed.values(), control_id),
        )
        control = cur.fetchone()

        if "frequency" in changed or "start_date" in changed:
            cur.execute(
                """
                DELETE FROM tasks
                WHERE control_id = %s AND status = 'pending'
                  AND (period_end >= %s OR period_start < %s)
                """,
                (control_id, today, control["start_date"]),
            )

        if changed.get("active") is False:
            cur.execute(
                """
                DELETE FROM tasks
                WHERE control_id = %s AND status = 'pending' AND period_start > %s
                """,
                (control_id, today),
            )

        if control["active"]:
            generate_tasks(cur, [control_id])

        db.audit(cur, user, "update", "control", control_id, {
            k: {"old": old[k], "new": v} for k, v in changed.items()
        })

    return _decorate_control(control)


@router.delete("/controls/{control_id}")
def archive_control(control_id: int, user: str = Depends(require_editor)):
    """No hard delete: the control is archived and its task history is kept."""

    today = today_local()

    with db.get_cursor() as cur:
        old = _get_control(cur, control_id)

        if not old["active"]:
            return {"message": "already_archived"}

        cur.execute(
            "UPDATE controls SET active = FALSE, updated_at = now() WHERE id = %s",
            (control_id,),
        )
        cur.execute(
            """
            DELETE FROM tasks
            WHERE control_id = %s AND status = 'pending' AND period_start > %s
            """,
            (control_id, today),
        )

        db.audit(cur, user, "archive", "control", control_id, {"title": old["title"]})

    return {"message": "archived"}


# ---------------------------------------------------------------- tasks

@router.get("/tasks")
def list_tasks(
    start: Optional[date] = None,
    end: Optional[date] = None,
    state: Optional[StateFilter] = None,
    control_id: Optional[int] = None,
    responsible: Optional[str] = None,
    user: str = Depends(get_current_user),
):
    today = today_local()

    where = ["(c.active OR t.status <> 'pending')"]
    params = []

    if start:
        where.append("t.due_date >= %s")
        params.append(start)

    if end:
        where.append("t.due_date <= %s")
        params.append(end)

    if control_id:
        where.append("t.control_id = %s")
        params.append(control_id)

    if responsible:
        where.append("c.responsible = %s")
        params.append(responsible)

    with db.get_cursor() as cur:
        generate_tasks(cur, until=end)
        cur.execute(
            TASK_SELECT + " WHERE " + " AND ".join(where) + " ORDER BY t.due_date, c.title",
            params,
        )
        rows = cur.fetchall()

    tasks = [_decorate_task(r, today) for r in rows]

    if state == "open":
        tasks = [t for t in tasks if t["state"] in OPEN_STATES]
    elif state:
        tasks = [t for t in tasks if t["state"] == state]

    return tasks


@router.post("/tasks/{task_id}/complete")
def complete_task(task_id: int, data: TaskNote, user: str = Depends(require_operator)):
    today = today_local()

    with db.get_cursor() as cur:
        task = _get_task(cur, task_id)

        if task["period_start"] > today:
            raise HTTPException(status_code=400, detail="period_not_started")

        if task["status"] != "pending":
            raise HTTPException(status_code=400, detail="task_not_open")

        note = data.note.strip()

        cur.execute(
            """
            UPDATE tasks
            SET status = 'done', completed_at = now(), completed_by = %s, note = %s
            WHERE id = %s
            """,
            (user, note, task_id),
        )

        db.audit(cur, user, "complete", "task", task_id, {
            "control": task["title"],
            "period": f"{task['period_start']} / {task['period_end']}",
            "note": note,
        })

        task = _get_task(cur, task_id)

    return _decorate_task(task, today)


@router.post("/tasks/{task_id}/na")
def mark_not_applicable(task_id: int, data: TaskNote, user: str = Depends(require_operator)):
    today = today_local()
    note = data.note.strip()

    if not note:
        raise HTTPException(status_code=400, detail="note_required")

    with db.get_cursor() as cur:
        task = _get_task(cur, task_id)

        if task["period_start"] > today:
            raise HTTPException(status_code=400, detail="period_not_started")

        if task["status"] != "pending":
            raise HTTPException(status_code=400, detail="task_not_open")

        cur.execute(
            """
            UPDATE tasks
            SET status = 'na', completed_at = now(), completed_by = %s, note = %s
            WHERE id = %s
            """,
            (user, note, task_id),
        )

        db.audit(cur, user, "not_applicable", "task", task_id, {
            "control": task["title"],
            "period": f"{task['period_start']} / {task['period_end']}",
            "note": note,
        })

        task = _get_task(cur, task_id)

    return _decorate_task(task, today)


@router.post("/tasks/{task_id}/reopen")
def reopen_task(task_id: int, user: str = Depends(require_operator)):
    today = today_local()

    with db.get_cursor() as cur:
        task = _get_task(cur, task_id)

        if task["status"] == "pending":
            raise HTTPException(status_code=400, detail="task_already_open")

        cur.execute(
            """
            UPDATE tasks
            SET status = 'pending', completed_at = NULL, completed_by = NULL
            WHERE id = %s
            """,
            (task_id,),
        )

        db.audit(cur, user, "reopen", "task", task_id, {
            "control": task["title"],
            "period": f"{task['period_start']} / {task['period_end']}",
            "previous_status": task["status"],
        })

        task = _get_task(cur, task_id)

    return _decorate_task(task, today)


# ---------------------------------------------------------------- summary

@router.get("/summary")
def summary(user: str = Depends(get_current_user)):
    today = today_local()
    month_start = today.replace(day=1)
    current_month_end = month_end(today.year, today.month)
    year_start = date(today.year, 1, 1)
    trend_start = add_months(month_start, -11)

    with db.get_cursor() as cur:
        generate_tasks(cur)

        cur.execute(
            TASK_SELECT
            + """
            WHERE (c.active OR t.status <> 'pending')
              AND (t.due_date >= %s OR t.status = 'pending')
            ORDER BY t.due_date, c.title
            """,
            (min(trend_start, year_start),),
        )
        tasks = [_decorate_task(r, today) for r in cur.fetchall()]

        cur.execute(
            "SELECT COUNT(*) FILTER (WHERE active) AS active, COUNT(*) AS total FROM controls"
        )
        control_counts = cur.fetchone()

        cur.execute(
            TASK_SELECT
            + " WHERE t.status = 'done' ORDER BY t.completed_at DESC LIMIT 5"
        )
        recent_done = [_decorate_task(r, today) for r in cur.fetchall()]

    open_tasks = [t for t in tasks if t["state"] in OPEN_STATES]

    this_month = [t for t in tasks if month_start <= t["due_date"] <= current_month_end]

    ytd = [
        t for t in tasks
        if year_start <= t["due_date"] <= today
        or (t["state"] == "done" and t["due_date"].year == today.year)
    ]

    trend = []

    for i in range(12):
        m = add_months(trend_start, i)
        m_end = month_end(m.year, m.month)
        items = [t for t in tasks if m <= t["due_date"] <= m_end]

        trend.append({
            "month": m.strftime("%Y-%m"),
            "total": len(items),
            "done": sum(1 for t in items if t["state"] == "done"),
            "na": sum(1 for t in items if t["state"] == "na"),
            "missed": sum(1 for t in items if t["state"] == "overdue"),
            "open": sum(1 for t in items if t["state"] in ("due_soon", "pending")),
            "rate": _rate(items),
        })

    by_responsible = {}

    for t in open_tasks:
        name = t["responsible"] or ""
        entry = by_responsible.setdefault(name, {"responsible": name, "open": 0, "overdue": 0})
        entry["open"] += 1
        if t["state"] == "overdue":
            entry["overdue"] += 1

    return {
        "today": today,
        "controls": control_counts,
        "counts": {
            "overdue": sum(1 for t in open_tasks if t["state"] == "overdue"),
            "due_soon": sum(1 for t in open_tasks if t["state"] == "due_soon"),
            "open": len(open_tasks),
        },
        "this_month": {
            "total": len(this_month),
            "done": sum(1 for t in this_month if t["state"] == "done"),
            "na": sum(1 for t in this_month if t["state"] == "na"),
            "open": sum(1 for t in this_month if t["state"] in OPEN_STATES),
            "rate": _rate(this_month),
        },
        "ytd_rate": _rate(ytd),
        "trend": trend,
        "by_responsible": sorted(
            by_responsible.values(),
            key=lambda e: (-e["overdue"], -e["open"], e["responsible"]),
        ),
        "upcoming": open_tasks[:10],
        "recent_done": recent_done,
    }
