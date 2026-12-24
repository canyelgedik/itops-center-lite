import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Ban, CheckCircle2, RefreshCw, RotateCcw, X } from "lucide-react";

import api from "../api";
import { compareText, includesText, t } from "../i18n";
import TaskActionModal from "../components/TaskActionModal";
import {
  STATE_STYLES,
  dueText,
  formatDate,
  formatDateTime,
  formatPeriod,
  frequencyLabel,
  parseDate,
  stateLabel,
  todayLocal,
} from "../utils/format";

const OPEN_STATES = ["overdue", "due_soon", "pending"];

function buildTabs() {
  const today = todayLocal();
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);

  return [
    { key: "open", label: t("tasks.tabs.open"), match: (task) => OPEN_STATES.includes(task.state) },
    { key: "overdue", label: t("tasks.tabs.overdue"), match: (task) => task.state === "overdue" },
    { key: "due_soon", label: t("tasks.tabs.due_soon"), match: (task) => task.state === "due_soon" },
    {
      key: "month",
      label: t("tasks.tabs.month"),
      match: (task) => {
        const d = parseDate(task.due_date);
        return d >= monthStart && d <= monthEnd;
      },
    },
    { key: "planned", label: t("tasks.tabs.planned"), match: (task) => task.state === "planned" },
    { key: "done", label: t("tasks.tabs.done"), match: (task) => task.state === "done" || task.state === "na" },
    { key: "all", label: t("tasks.tabs.all"), match: () => true },
  ];
}

const emptyText = (tab, days) => t(`tasks.empty.${tab}`, { count: days });

export default function TasksPage({ search, refreshKey, onChanged, showToast, onError, canOperate, appSettings }) {

  const [params, setParams] = useSearchParams();
  const tabs = useMemo(buildTabs, []);

  const tabKey = tabs.some((task) => task.key === params.get("tab")) ? params.get("tab") : "open";
  const controlFilter = params.get("control") || "";

  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [responsible, setResponsible] = useState("");
  const [modal, setModal] = useState({ open: false, mode: "complete", task: null });

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    api
      .get("/v2/tasks", { params: controlFilter ? { control_id: controlFilter } : {} })
      .then((res) => { if (!cancelled) setTasks(res.data); })
      .catch((err) => { if (!cancelled) onError(err, t("tasks.loadFailed")); })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, [refreshKey, controlFilter]);

  const responsibles = useMemo(
    () => [...new Set(tasks.map((task) => task.responsible).filter(Boolean))]
      .sort(compareText),
    [tasks]
  );

  const base = useMemo(() => {
    const term = search.trim();

    return tasks.filter((task) => {
      if (responsible && task.responsible !== responsible) return false;
      if (!term) return true;

      return [task.title, task.responsible, task.note, task.category, task.reference]
        .some((v) => includesText(v, term));
    });
  }, [tasks, search, responsible]);

  const counts = useMemo(
    () => Object.fromEntries(tabs.map((tab) => [tab.key, base.filter(tab.match).length])),
    [tabs, base]
  );

  const visible = useMemo(() => {
    const tab = tabs.find((task) => task.key === tabKey);
    const list = base.filter(tab.match);

    if (tabKey === "done") {
      return [...list].sort((a, b) => String(b.completed_at).localeCompare(String(a.completed_at)));
    }

    return list;
  }, [tabs, tabKey, base]);

  const controlTitle = controlFilter && tasks[0] ? tasks[0].title : "";

  const changeParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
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

        <div className="flex flex-wrap gap-2">

          {tabs.map((tab) => {
            const active = tab.key === tabKey;
            const alert = tab.key === "overdue" && counts.overdue > 0;

            return (
              <button
                key={tab.key}
                onClick={() => changeParam("tab", tab.key)}
                className={`px-4 py-2 rounded-xl text-sm font-medium transition flex items-center gap-2 ${
                  active ? "bg-blue-600 text-white" : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                {tab.label}
                <span
                  className={`text-xs px-2 py-0.5 rounded-full ${
                    active ? "bg-white/20" : alert ? "bg-red-500/30 text-red-200" : "bg-slate-700"
                  }`}
                >
                  {counts[tab.key]}
                </span>
              </button>
            );
          })}

        </div>

        <div className="flex items-center gap-3">

          <select
            value={responsible}
            onChange={(e) => setResponsible(e.target.value)}
            className="bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm outline-none focus:border-blue-500"
          >
            <option value="">{t("common.allResponsibles")}</option>
            {responsibles.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>

          <button
            onClick={onChanged}
            title={t("common.refresh")}
            className="bg-slate-800 hover:bg-slate-700 border border-slate-700 p-2 rounded-xl transition"
          >
            <RefreshCw size={18} />
          </button>

        </div>

      </div>

      {controlFilter && (
        <div className="mb-4 flex items-center gap-3 text-sm">
          <span className="bg-blue-500/10 border border-blue-500/30 text-blue-300 px-3 py-2 rounded-xl">
            {t("tasks.controlFilter")}: {controlTitle || `#${controlFilter}`}
          </span>
          <button
            onClick={() => changeParam("control", "")}
            className="flex items-center gap-1 text-slate-400 hover:text-white transition"
          >
            <X size={14} /> {t("tasks.clearFilter")}
          </button>
        </div>
      )}

      <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden">

        <div
          className="overflow-x-auto"
          style={{ scrollbarWidth: "thin", scrollbarColor: "#334155 #0f172a" }}
        >

          <table className="w-full text-sm">

            <thead className="bg-slate-800 text-slate-300">
              <tr>
                <th className="text-left px-4 py-3 font-semibold">{t("tasks.col.state")}</th>
                <th className="text-left px-4 py-3 font-semibold">{t("tasks.col.control")}</th>
                <th className="text-left px-4 py-3 font-semibold">{t("tasks.col.responsible")}</th>
                <th className="text-left px-4 py-3 font-semibold">{t("tasks.col.period")}</th>
                <th className="text-left px-4 py-3 font-semibold">{t("tasks.col.due")}</th>
                <th className="text-left px-4 py-3 font-semibold">{t("tasks.col.result")}</th>
                <th className="text-left px-4 py-3 font-semibold">{t("tasks.col.note")}</th>
                <th className="text-right px-4 py-3 font-semibold">{t("common.actions")}</th>
              </tr>
            </thead>

            <tbody>

              {visible.map((task) => {
                const isOpen = OPEN_STATES.includes(task.state);
                const isClosed = task.state === "done" || task.state === "na";

                return (
                  <tr key={task.id} className="border-b border-slate-800 hover:bg-slate-800/40 transition">

                    <td className="px-4 py-3">
                      <span className={`inline-flex whitespace-nowrap px-3 py-1 rounded border text-xs font-semibold ${STATE_STYLES[task.state]}`}>
                        {stateLabel(task.state)}
                      </span>
                    </td>

                    <td className="px-4 py-3">
                      <div className="font-medium">{task.title}</div>
                      <div className="text-xs text-slate-500">
                        {[task.category, task.reference, frequencyLabel(task.frequency)].filter(Boolean).join(" · ")}
                      </div>
                    </td>

                    <td className="px-4 py-3 whitespace-nowrap text-slate-300">
                      {task.responsible || "-"}
                    </td>

                    <td className="px-4 py-3 whitespace-nowrap text-slate-300">
                      {formatPeriod(task.period_start, task.period_end, task.frequency)}
                    </td>

                    <td className="px-4 py-3 whitespace-nowrap">
                      <div>{formatDate(task.due_date)}</div>
                      <div className={`text-xs ${task.state === "overdue" ? "text-red-400" : "text-slate-500"}`}>
                        {dueText(task.due_date, task.state)}
                      </div>
                    </td>

                    <td className="px-4 py-3 whitespace-nowrap">
                      {isClosed ? (
                        <>
                          <div className="text-slate-300">{task.completed_by}</div>
                          <div className="text-xs text-slate-500">{formatDateTime(task.completed_at)}</div>
                        </>
                      ) : (
                        <span className="text-slate-600">-</span>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      <div className="max-w-[220px] truncate text-slate-400" title={task.note}>
                        {task.note || "-"}
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      <div className={`flex justify-end gap-2 ${canOperate ? "" : "hidden"}`}>

                        {isOpen && (
                          <>
                            <button
                              onClick={() => setModal({ open: true, mode: "complete", task: task })}
                              className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition"
                            >
                              <CheckCircle2 size={16} /> {t("taskAction.complete")}
                            </button>

                            <button
                              onClick={() => setModal({ open: true, mode: "na", task: task })}
                              title={t("state.na")}
                              className="bg-slate-800 hover:bg-slate-700 border border-slate-700 p-2 rounded-xl transition"
                            >
                              <Ban size={16} className="text-violet-300" />
                            </button>
                          </>
                        )}

                        {isClosed && (
                          <button
                            onClick={() => reopen(task)}
                            className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 rounded-xl text-xs whitespace-nowrap transition"
                          >
                            <RotateCcw size={14} /> {t("taskAction.reopen")}
                          </button>
                        )}

                        {task.state === "planned" && (
                          <span className="text-xs text-slate-500 whitespace-nowrap">{t("taskAction.notStarted")}</span>
                        )}

                      </div>
                    </td>

                  </tr>
                );
              })}

            </tbody>

          </table>

        </div>

        {loading && (
          <div className="text-center text-slate-500 py-12">{t("common.loading")}</div>
        )}

        {!loading && visible.length === 0 && (
          <div className="text-center text-slate-400 py-12">{emptyText(tabKey, appSettings?.due_soon_days ?? 7)}</div>
        )}

      </div>

    </>
  );
}
