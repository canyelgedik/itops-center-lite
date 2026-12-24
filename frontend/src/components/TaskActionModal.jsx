import { useEffect, useState } from "react";
import { Ban, CheckCircle2, X } from "lucide-react";

import { t } from "../i18n";
import { formatDate, formatPeriod } from "../utils/format";

export default function TaskActionModal({ open, mode, task, onClose, onConfirm }) {

  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setNote("");
      setSaving(false);
    }
  }, [open, mode, task?.id]);

  useEffect(() => {
    if (!open) return;

    const handleKey = (e) => {
      if (e.key === "Escape") onClose();
    };

    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open || !task) return null;

  const isNa = mode === "na";
  const canSubmit = !saving && (!isNa || note.trim() !== "");

  const submit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSaving(true);
    const ok = await onConfirm(note.trim());
    if (!ok) setSaving(false);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">

      <div onClick={onClose} className="absolute inset-0 bg-black/70 backdrop-blur-sm" />

      <form
        onSubmit={submit}
        className="relative z-10 w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl p-8 text-white"
      >

        <div className="flex items-start justify-between mb-6">

          <div className="flex items-center gap-3">

            <div className={`p-3 rounded-2xl ${isNa ? "bg-violet-500/15" : "bg-emerald-500/15"}`}>
              {isNa
                ? <Ban size={22} className="text-violet-300" />
                : <CheckCircle2 size={22} className="text-emerald-300" />}
            </div>

            <h2 className="text-2xl font-semibold">
              {isNa ? t("taskAction.naTitle") : t("taskAction.completeTitle")}
            </h2>

          </div>

          <button
            type="button"
            onClick={onClose}
            className="bg-slate-800 hover:bg-slate-700 p-2 rounded-xl transition"
          >
            <X size={18} />
          </button>

        </div>

        <div className="bg-slate-800/60 border border-slate-700 rounded-2xl p-4 mb-6">

          <p className="font-semibold">{task.title}</p>

          <p className="text-sm text-slate-400 mt-1">
            {t("taskAction.period")}: {formatPeriod(task.period_start, task.period_end, task.frequency)}
            {" · "}
            {t("taskAction.due")}: {formatDate(task.due_date)}
          </p>

          {task.responsible && (
            <p className="text-sm text-slate-400">{t("taskAction.responsible")}: {task.responsible}</p>
          )}

        </div>

        <label className="block text-sm text-slate-400 mb-2">
          {isNa ? t("taskAction.reasonRequired") : t("taskAction.noteOptional")}
        </label>

        <textarea
          autoFocus
          rows={4}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={
            isNa
              ? t("taskAction.reasonPlaceholder")
              : t("taskAction.notePlaceholder")
          }
          className="w-full bg-slate-800 border border-slate-700 rounded-2xl px-4 py-3 outline-none focus:border-blue-500 transition resize-none"
        />

        <div className="flex justify-end gap-3 mt-6">

          <button
            type="button"
            onClick={onClose}
            className="bg-slate-700 hover:bg-slate-600 px-5 py-3 rounded-xl transition"
          >
            {t("common.cancel")}
          </button>

          <button
            type="submit"
            disabled={!canSubmit}
            className={`px-5 py-3 rounded-xl font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed ${
              isNa ? "bg-violet-600 hover:bg-violet-700" : "bg-emerald-600 hover:bg-emerald-700"
            }`}
          >
            {saving ? t("common.saving") : isNa ? t("taskAction.naSubmit") : t("taskAction.completeSubmit")}
          </button>

        </div>

      </form>

    </div>
  );
}
