import { useEffect, useMemo, useState } from "react";
import { Ban, CheckCircle2, ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";

import api from "../api";
import { compareText, includesText, t } from "../i18n";
import TaskActionModal from "../components/TaskActionModal";
import {
  STATE_STYLES,
  dueText,
  formatDate,
  formatPeriod,
  monthName,
  parseDate,
  STATE_CODES,
  stateLabel,
  toIsoDate,
  todayLocal,
  weekdayNames,
} from "../utils/format";

const OPEN_STATES = ["overdue", "due_soon", "pending"];


const MAX_CHIPS = 3;

function buildGrid(year, month) {
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const startOffset = (first.getDay() + 6) % 7;
  const endOffset = 6 - ((last.getDay() + 6) % 7);

  const start = new Date(year, month, 1 - startOffset);
  const end = new Date(year, month, last.getDate() + endOffset);

  const days = [];
  for (let d = new Date(start); d <= end; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    days.push(d);
  }

  return { start, end, days };
}

export default function CalendarPage({ search, refreshKey, onChanged, showToast, onError, canOperate }) {

  const today = useMemo(todayLocal, []);
  const weekdays = useMemo(() => weekdayNames("short"), []);
  const weekdaysLong = useMemo(() => weekdayNames("long"), []);
  const legend = STATE_CODES.map((state) => [state, stateLabel(state)]);
  const todayIso = toIsoDate(today);

  const [cursor, setCursor] = useState({ year: today.getFullYear(), month: today.getMonth() });
  const [selected, setSelected] = useState(todayIso);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [responsible, setResponsible] = useState("");
  const [modal, setModal] = useState({ open: false, mode: "complete", task: null });

  const grid = useMemo(() => buildGrid(cursor.year, cursor.month), [cursor]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    api
      .get("/v2/tasks", { params: { start: toIsoDate(grid.start), end: toIsoDate(grid.end) } })
      .then((res) => { if (!cancelled) setTasks(res.data); })
      .catch((err) => { if (!cancelled) onError(err, t("calendar.loadFailed")); })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, [refreshKey, grid]);

  const responsibles = useMemo(
    () => [...new Set(tasks.map((task) => task.responsible).filter(Boolean))]
      .sort(compareText),
    [tasks]
  );

  const filtered = useMemo(() => {
    const term = search.trim();

    return tasks.filter((task) => {
      if (responsible && task.responsible !== responsible) return false;
      if (!term) return true;

      return [task.title, task.responsible, task.note, task.category, task.reference]
        .some((v) => includesText(v, term));
    });
  }, [tasks, search, responsible]);

  const byDate = useMemo(() => {
    const map = {};
    for (const task of filtered) {
      const key = String(task.due_date).slice(0, 10);
      (map[key] ||= []).push(task);
    }
    return map;
  }, [filtered]);

  const monthCounts = useMemo(() => {
    const counts = {};
    for (const task of filtered) {
      const d = parseDate(task.due_date);
      if (d.getFullYear() === cursor.year && d.getMonth() === cursor.month) {
        counts[task.state] = (counts[task.state] || 0) + 1;
      }
    }
    return counts;
  }, [filtered, cursor]);

  const selectedTasks = byDate[selected] || [];
  const selectedDate = parseDate(selected);

  const changeMonth = (delta) => {
    const next = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: next.getFullYear(), month: next.getMonth() });

    const sameAsToday =
      next.getFullYear() === today.getFullYear() && next.getMonth() === today.getMonth();

    setSelected(sameAsToday ? todayIso : toIsoDate(next));
  };

  const goToday = () => {
    setCursor({ year: today.getFullYear(), month: today.getMonth() });
    setSelected(todayIso);
  };

  const closeModal = () => setModal((m) => ({ ...m, open: false, task: null }));

  const runAction = async (task, mode, note) => {
    try {
      if (mode === "complete") {
        await api.post(`/v2/tasks/${task.id}/complete`, { note });
        showToast(t("taskAction.completed"));
      } else {
        await api.post(`/v2/tasks/${task.id}/na`, { note });
        showToast(t("taskAction.markedNa"));
      }
      closeModal();
      onChanged();
      return true;
    } catch (err) {
      onError(err, t("common.actionFailed"));
      return false;
    }
  };

  const reopen = async (task) => {
    const period = formatPeriod(task.period_start, task.period_end, task.frequency);
    if (!window.confirm(t("taskAction.reopenConfirm", { title: task.title, period }))) return;

    try {
      await api.post(`/v2/tasks/${task.id}/reopen`);
      showToast(t("taskAction.reopened"));
      onChanged();
    } catch (err) {
      onError(err, t("taskAction.reopenFailed"));
    }
  };

  return (
    <>

      <TaskActionModal
        open={modal.open}
        mode={modal.mode}
        task={modal.task}
        onClose={closeModal}
        onConfirm={(note) => runAction(modal.task, modal.mode, note)}
      />

      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4 mb-6 flex flex-wrap items-center justify-between gap-4">

        <div className="flex items-center gap-3">

          <button
            onClick={() => changeMonth(-1)}
            title={t("calendar.prevMonth")}
            className="bg-slate-800 hover:bg-slate-700 border border-slate-700 p-2 rounded-xl transition"
          >
            <ChevronLeft size={18} />
          </button>

          <h2 className="text-xl font-semibold min-w-[160px] text-center">
            {monthName(cursor.month)} {cursor.year}
          </h2>

          <button
            onClick={() => changeMonth(1)}
            title={t("calendar.nextMonth")}
            className="bg-slate-800 hover:bg-slate-700 border border-slate-700 p-2 rounded-xl transition"
          >
            <ChevronRight size={18} />
          </button>

          <button
            onClick={goToday}
            className="bg-slate-800 hover:bg-slate-700 border border-slate-700 px-4 py-2 rounded-xl text-sm transition"
          >
            {t("calendar.today")}
          </button>

          {loading && <span className="text-xs text-slate-500">{t("common.loading")}</span>}

        </div>

        <div className="flex flex-wrap items-center gap-4">

          <div className="hidden xl:flex items-center gap-3">
            {legend.map(([state, label]) => (
              <span key={state} className={`text-xs px-2 py-1 rounded-md border ${STATE_STYLES[state]}`}>
                {label}
              </span>
            ))}
          </div>

          <select
            value={responsible}
            onChange={(e) => setResponsible(e.target.value)}
            className="bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm outline-none focus:border-blue-500"
          >
            <option value="">{t("common.allResponsibles")}</option>
            {responsibles.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>

        </div>

      </div>

      <div className="grid grid-cols-1 2xl:grid-cols-4 gap-6">

        <div className="2xl:col-span-3 bg-slate-900 border border-slate-800 rounded-3xl p-4 min-w-0">

          <div className="grid grid-cols-7 mb-2">
            {weekdays.map((d) => (
              <div key={d} className="text-center text-xs font-semibold text-slate-400 py-2">{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-px bg-slate-800 border border-slate-800 rounded-2xl overflow-hidden">

            {grid.days.map((day) => {
              const iso = toIsoDate(day);
              const dayTasks = byDate[iso] || [];
              const inMonth = day.getMonth() === cursor.month;
              const isToday = iso === todayIso;
              const isSelected = iso === selected;

              return (
                <button
                  key={iso}
                  onClick={() => setSelected(iso)}
                  className={`bg-slate-900 hover:bg-slate-800/70 min-h-[118px] p-2 text-left flex flex-col gap-1 transition ${
                    inMonth ? "" : "opacity-40"
                  } ${isSelected ? "ring-2 ring-inset ring-blue-500" : ""}`}
                >

                  <div className="flex justify-end">
                    <span
                      className={`text-sm w-7 h-7 flex items-center justify-center rounded-full ${
                        isToday ? "bg-blue-600 text-white font-semibold" : "text-slate-300"
                      }`}
                    >
                      {day.getDate()}
                    </span>
                  </div>

                  {dayTasks.slice(0, MAX_CHIPS).map((task) => (
                    <div
                      key={task.id}
                      title={`${task.title} · ${stateLabel(task.state)}`}
                      className={`w-full truncate text-xs px-2 py-1 rounded-md border ${STATE_STYLES[task.state]}`}
                    >
                      {task.title}
                    </div>
                  ))}

                  {dayTasks.length > MAX_CHIPS && (
                    <div className="text-xs text-slate-400 px-1">
                      {t("calendar.more", { count: dayTasks.length - MAX_CHIPS })}
                    </div>
                  )}

                </button>
              );
            })}

          </div>

        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 min-w-0">

          <p className="text-sm text-slate-400 mb-3">{t("calendar.monthSummary", { month: monthName(cursor.month) })}</p>

          <div className="flex flex-wrap gap-2 mb-6 pb-6 border-b border-slate-800">
            {legend.filter(([state]) => monthCounts[state]).map(([state, label]) => (
              <span key={state} className={`text-xs px-2 py-1 rounded-md border ${STATE_STYLES[state]}`}>
                {label}: {monthCounts[state]}
              </span>
            ))}
            {Object.keys(monthCounts).length === 0 && (
              <span className="text-sm text-slate-500">{t("dashboard.noTasksThisMonth")}</span>
            )}
          </div>

          <h3 className="text-lg font-semibold">{formatDate(selected)}</h3>
          <p className="text-sm text-slate-400 mb-5">
            {weekdaysLong[(selectedDate.getDay() + 6) % 7]}
          </p>

          {selectedTasks.length === 0 ? (
            <p className="text-slate-500 text-sm">{t("calendar.noTasksDay")}</p>
          ) : (
            <div className="space-y-3">
              {selectedTasks.map((task) => {
                const isOpen = OPEN_STATES.includes(task.state);
                const isClosed = task.state === "done" || task.state === "na";

                return (
                  <div key={task.id} className="bg-slate-800/60 border border-slate-700 rounded-2xl p-4">

                    <div className="flex items-start justify-between gap-2 mb-2">
                      <p className="font-medium">{task.title}</p>
                      <span className={`shrink-0 text-xs px-2 py-0.5 rounded border ${STATE_STYLES[task.state]}`}>
                        {stateLabel(task.state)}
                      </span>
                    </div>

                    <p className="text-xs text-slate-400">
                      {formatPeriod(task.period_start, task.period_end, task.frequency)}
                      {" · "}
                      {task.responsible || t("common.unassigned")}
                    </p>

                    {isOpen && (
                      <p className={`text-xs mt-1 ${task.state === "overdue" ? "text-red-400" : "text-slate-500"}`}>
                        {dueText(task.due_date, task.state)}
                      </p>
                    )}

                    {isClosed && (
                      <p className="text-xs text-slate-500 mt-1">
                        {task.completed_by}{task.note ? ` · ${task.note}` : ""}
                      </p>
                    )}

                    <div className={`flex gap-2 mt-3 ${canOperate ? "" : "hidden"}`}>

                      {isOpen && (
                        <>
                          <button
                            onClick={() => setModal({ open: true, mode: "complete", task: task })}
                            className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 px-3 py-2 rounded-xl text-xs font-semibold transition"
                          >
                            <CheckCircle2 size={14} /> {t("taskAction.complete")}
                          </button>
                          <button
                            onClick={() => setModal({ open: true, mode: "na", task: task })}
                            title={t("state.na")}
                            className="bg-slate-800 hover:bg-slate-700 border border-slate-700 p-2 rounded-xl transition"
                          >
                            <Ban size={14} className="text-violet-300" />
                          </button>
                        </>
                      )}

                      {isClosed && (
                        <button
                          onClick={() => reopen(task)}
                          className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 rounded-xl text-xs transition"
                        >
                          <RotateCcw size={14} /> {t("taskAction.reopen")}
                        </button>
                      )}

                      {task.state === "planned" && (
                        <span className="text-xs text-slate-500">{t("taskAction.notStarted")}</span>
                      )}

                    </div>

                  </div>
                );
              })}
            </div>
          )}

        </div>

      </div>

    </>
  );
}
