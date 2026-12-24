import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, Bell, CheckCircle2, Clock3, X } from "lucide-react";

import { t } from "../i18n";
import { dueText, formatDate } from "../utils/format";

function TaskItem({ task, tone }) {
  const Icon = tone === "red" ? AlertTriangle : Clock3;

  return (
    <div className="bg-slate-800 border border-slate-700 rounded-2xl p-4 flex items-start gap-3">

      <div className={`p-2 rounded-xl ${tone === "red" ? "bg-red-500/10" : "bg-amber-500/10"}`}>
        <Icon size={18} className={tone === "red" ? "text-red-400" : "text-amber-400"} />
      </div>

      <div className="min-w-0">
        <p className="font-semibold text-white truncate">{task.title}</p>
        <p className="text-sm text-slate-400">
          {task.responsible || t("common.unassigned")} · {formatDate(task.due_date)}
        </p>
        <p className={`text-xs ${tone === "red" ? "text-red-400" : "text-amber-400"}`}>
          {dueText(task.due_date, task.state)}
        </p>
      </div>

    </div>
  );
}

export default function NotificationDrawer({ open, setOpen, tasks = [], dueSoonDays = 7 }) {

  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;

    const handleKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open, setOpen]);

  const overdue = tasks.filter((task) => task.state === "overdue");
  const dueSoon = tasks.filter((task) => task.state === "due_soon");
  const hasAny = overdue.length + dueSoon.length > 0;

  const goToList = () => {
    setOpen(false);
    navigate(`/tasks?tab=${overdue.length ? "overdue" : "due_soon"}`);
  };

  return (
    <>

      {open && (
        <div onClick={() => setOpen(false)} className="fixed inset-0 bg-black/50 z-[60]" />
      )}

      <div
        className={`fixed top-0 right-0 h-screen w-[400px] max-w-full bg-slate-900 border-l border-slate-800 z-[70] flex flex-col transition-transform duration-300 ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
      >

        <div className="flex items-center justify-between p-6 border-b border-slate-800">

          <div className="flex items-center gap-3">
            <Bell className="text-blue-400" />
            <h2 className="text-2xl font-semibold text-white">{t("nav.notifications")}</h2>
          </div>

          <button
            onClick={() => setOpen(false)}
            className="bg-slate-800 hover:bg-slate-700 p-2 rounded-xl text-white"
          >
            <X size={18} />
          </button>

        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">

          {!hasAny && (
            <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-6 text-center">
              <CheckCircle2 size={32} className="text-emerald-400 mx-auto mb-3" />
              <p className="font-semibold text-white mb-1">{t("notifications.allClearTitle")}</p>
              <p className="text-sm text-slate-400">
                {t("notifications.allClearText", { count: dueSoonDays })}
              </p>
            </div>
          )}

          {overdue.length > 0 && (
            <div>
              <p className="text-sm font-semibold text-red-300 mb-3">{t("notifications.overdue", { count: overdue.length })}</p>
              <div className="space-y-3">
                {overdue.map((task) => <TaskItem key={task.id} task={task} tone="red" />)}
              </div>
            </div>
          )}

          {dueSoon.length > 0 && (
            <div>
              <p className="text-sm font-semibold text-amber-300 mb-3">{t("notifications.dueSoon", { count: dueSoon.length })}</p>
              <div className="space-y-3">
                {dueSoon.map((task) => <TaskItem key={task.id} task={task} tone="amber" />)}
              </div>
            </div>
          )}

        </div>

        {hasAny && (
          <div className="p-6 border-t border-slate-800">
            <button
              onClick={goToList}
              className="w-full bg-blue-600 hover:bg-blue-700 rounded-2xl py-3 font-semibold text-white transition"
            >
              {t("notifications.showInList")}
            </button>
          </div>
        )}

      </div>

    </>
  );
}
