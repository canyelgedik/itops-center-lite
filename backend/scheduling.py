import calendar
from datetime import date, datetime, timedelta

import config
import settings

# English labels for API consumers. The web interface translates the codes itself.
FREQUENCY_LABELS = {
    "daily": "Daily",
    "weekly": "Weekly",
    "monthly": "Monthly",
    "quarterly": "Quarterly",
    "semiannual": "Semi-annual",
    "annual": "Annual",
}

STATE_LABELS = {
    "overdue": "Overdue",
    "due_soon": "Due soon",
    "pending": "Pending",
    "planned": "Planned",
    "done": "Done",
    "na": "Not applicable",
}


def today_local() -> date:
    return datetime.now(config.LOCAL_TZ).date()


def month_end(year: int, month: int) -> date:
    return date(year, month, calendar.monthrange(year, month)[1])


def add_months(d: date, months: int) -> date:
    index = d.month - 1 + months
    year = d.year + index // 12
    month = index % 12 + 1
    day = min(d.day, calendar.monthrange(year, month)[1])
    return date(year, month, day)


def period_for(frequency: str, d: date):
    """Start and end date of the period that contains d.
    Daily controls are tracked as one monthly confirmation task."""

    if frequency == "weekly":
        start = d - timedelta(days=d.weekday())
        return start, start + timedelta(days=6)

    if frequency in ("daily", "monthly"):
        return date(d.year, d.month, 1), month_end(d.year, d.month)

    if frequency == "quarterly":
        first_month = ((d.month - 1) // 3) * 3 + 1
        return date(d.year, first_month, 1), month_end(d.year, first_month + 2)

    if frequency == "semiannual":
        first_month = 1 if d.month <= 6 else 7
        return date(d.year, first_month, 1), month_end(d.year, first_month + 5)

    if frequency == "annual":
        return date(d.year, 1, 1), date(d.year, 12, 31)

    raise ValueError(f"Unknown frequency: {frequency}")


def periods_between(frequency: str, begin: date, end: date):
    periods = []
    current = begin

    while current <= end:
        p_start, p_end = period_for(frequency, current)
        p_start = max(p_start, begin)
        periods.append((p_start, p_end))
        current = p_end + timedelta(days=1)

    return periods


def generation_horizon(today: date = None) -> date:
    today = today or today_local()
    target = add_months(today, settings.current()["lookahead_months"])
    return month_end(target.year, target.month)


def task_state(status: str, period_start: date, due_date: date, today: date) -> str:
    if status == "done":
        return "done"
    if status == "na":
        return "na"
    if period_start > today:
        return "planned"
    if due_date < today:
        return "overdue"
    if (due_date - today).days <= settings.current()["due_soon_days"]:
        return "due_soon"
    return "pending"


def generate_tasks(cur, control_ids=None, until=None) -> int:
    """Creates the missing period tasks for active controls.
    A period is never created twice. Returns the number of tasks created."""

    end = generation_horizon()
    if until is not None:
        end = max(end, min(until, add_months(today_local(), 24)))

    sql = """
        SELECT c.id, c.frequency, c.start_date, MAX(t.period_end) AS last_end
        FROM controls c
        LEFT JOIN tasks t ON t.control_id = c.id
        WHERE c.active
    """
    params = []

    if control_ids:
        sql += " AND c.id = ANY(%s)"
        params.append(list(control_ids))

    sql += " GROUP BY c.id"

    cur.execute(sql, params)
    rows = cur.fetchall()

    created = 0

    for row in rows:
        begin = row["start_date"]

        if row["last_end"] is not None:
            begin = max(begin, row["last_end"] + timedelta(days=1))

        if begin > end:
            continue

        for p_start, p_end in periods_between(row["frequency"], begin, end):
            cur.execute(
                """
                INSERT INTO tasks (control_id, period_start, period_end, due_date)
                VALUES (%s, %s, %s, %s)
                ON CONFLICT (control_id, period_start) DO NOTHING
                """,
                (row["id"], p_start, p_end, p_end),
            )
            created += cur.rowcount

    return created
