import { locale, t } from "../i18n";

export const FREQUENCY_CODES = ["daily", "weekly", "monthly", "quarterly", "semiannual", "annual"];

export const STATE_CODES = ["overdue", "due_soon", "pending", "planned", "done", "na"];

export const frequencyLabel = (code) => t(`frequency.${code}`);

export const stateLabel = (code) => t(`state.${code}`);

export const STATE_STYLES = {
  overdue: "bg-red-500/15 text-red-300 border-red-500/30",
  due_soon: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  pending: "bg-blue-500/15 text-blue-300 border-blue-500/30",
  planned: "bg-slate-500/15 text-slate-300 border-slate-500/30",
  done: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  na: "bg-violet-500/15 text-violet-300 border-violet-500/30",
};

const pad = (n) => String(n).padStart(2, "0");

export function parseDate(value) {
  if (!value) return null;
  const [y, m, d] = String(value).slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function todayLocal() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export function toIsoDate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const fmt = (date, options) => new Intl.DateTimeFormat(locale(), options).format(date);

export const monthName = (monthIndex, style = "long") => fmt(new Date(2024, monthIndex, 1), { month: style });

/** Monday-first weekday names. */
export const weekdayNames = (style = "short") =>
  Array.from({ length: 7 }, (_, i) => fmt(new Date(2024, 0, 1 + i), { weekday: style }));

export function formatMonthYear(date, style = "long") {
  return fmt(date, { month: style, year: "numeric" });
}

export function formatDate(value) {
  const d = parseDate(value);
  if (!d) return "-";
  return fmt(d, { day: "2-digit", month: "short", year: "numeric" });
}

export function formatDateTime(value) {
  if (!value) return "-";
  return new Date(value).toLocaleString(locale(), {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatPercent(value) {
  if (value === null || value === undefined) return "-";
  return new Intl.NumberFormat(locale(), { style: "percent", maximumFractionDigits: 1 }).format(value / 100);
}

export function formatPeriod(start, end, frequency) {
  const s = parseDate(start);
  const e = parseDate(end);

  if (!s || !e) return "-";

  const sameYear = s.getFullYear() === e.getFullYear();
  const short = (d) => monthName(d.getMonth(), "short");

  if (frequency === "weekly") {
    if (s.getMonth() === e.getMonth()) {
      return `${s.getDate()}–${e.getDate()} ${short(e)} ${e.getFullYear()}`;
    }
    return `${s.getDate()} ${short(s)} – ${e.getDate()} ${short(e)} ${e.getFullYear()}`;
  }

  if (sameYear && s.getMonth() === e.getMonth()) {
    return formatMonthYear(s);
  }

  if (sameYear && s.getMonth() === 0 && e.getMonth() === 11) {
    return `${s.getFullYear()}`;
  }

  if (sameYear) {
    return `${short(s)} – ${short(e)} ${e.getFullYear()}`;
  }

  return `${short(s)} ${s.getFullYear()} – ${short(e)} ${e.getFullYear()}`;
}

export function dueText(due, state) {
  if (!due || state === "done" || state === "na") return "";

  const diff = Math.round((parseDate(due) - todayLocal()) / 86400000);

  if (diff < 0) return t("due.overdue", { count: -diff });
  if (diff === 0) return t("due.today");
  return t("due.left", { count: diff });
}
