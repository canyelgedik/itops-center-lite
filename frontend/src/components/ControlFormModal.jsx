import { useEffect, useState } from "react";
import { AlertTriangle, Save, X } from "lucide-react";

import { t } from "../i18n";
import { FREQUENCY_CODES, frequencyLabel, toIsoDate, todayLocal } from "../utils/format";

function emptyForm() {
  return {
    title: "",
    description: "",
    category: "",
    reference: "",
    frequency: "monthly",
    responsible: "",
    start_date: toIsoDate(todayLocal()),
  };
}

function fromControl(c) {
  return {
    title: c.title || "",
    description: c.description || "",
    category: c.category || "",
    reference: c.reference || "",
    frequency: c.frequency || "monthly",
    responsible: c.responsible || "",
    start_date: String(c.start_date || "").slice(0, 10),
  };
}

const inputClass =
  "w-full bg-slate-800 border border-slate-700 rounded-2xl px-4 py-3 text-white outline-none focus:border-blue-500 transition";

export default function ControlFormModal({
  open,
  control,
  categories = [],
  responsibles = [],
  onClose,
  onSave,
}) {

  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(control ? fromControl(control) : emptyForm());
      setSaving(false);
    }
  }, [open, control]);

  useEffect(() => {
    if (!open) return;

    const handleKey = (e) => {
      if (e.key === "Escape") onClose();
    };

    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const isEdit = Boolean(control);

  const scheduleChanged =
    isEdit &&
    (form.frequency !== control.frequency ||
      form.start_date !== String(control.start_date).slice(0, 10));

  const canSubmit = !saving && form.title.trim() !== "" && form.start_date !== "";

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSaving(true);
    const ok = await onSave({ ...form });
    if (!ok) setSaving(false);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">

      <div onClick={onClose} className="absolute inset-0 bg-black/70 backdrop-blur-sm" />

      <form
        onSubmit={submit}
        className="relative z-10 w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl p-8 text-white"
      >

        <div className="flex items-start justify-between mb-8">

          <div>
            <h2 className="text-3xl font-semibold mb-2">
              {isEdit ? t("controlForm.editTitle") : t("controlForm.newTitle")}
            </h2>
            <p className="text-slate-400">
              {t("controlForm.intro")}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="bg-slate-800 hover:bg-slate-700 p-3 rounded-2xl transition"
          >
            <X size={20} />
          </button>

        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

          <div className="md:col-span-2">
            <label className="block text-slate-400 mb-2 text-sm">{t("controlForm.title")} *</label>
            <input
              autoFocus
              value={form.title}
              onChange={set("title")}
              placeholder={t("controlForm.titlePlaceholder")}
              className={inputClass}
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-slate-400 mb-2 text-sm">{t("controlForm.description")}</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={set("description")}
              placeholder={t("controlForm.descriptionPlaceholder")}
              className={`${inputClass} resize-none`}
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-2 text-sm">{t("controlForm.category")}</label>
            <input
              list="category-options"
              value={form.category}
              onChange={set("category")}
              placeholder={t("controlForm.categoryPlaceholder")}
              className={inputClass}
            />
            <datalist id="category-options">
              {categories.map((c) => <option key={c} value={c} />)}
            </datalist>
          </div>

          <div>
            <label className="block text-slate-400 mb-2 text-sm">{t("controlForm.reference")}</label>
            <input
              value={form.reference}
              onChange={set("reference")}
              placeholder={t("controlForm.referencePlaceholder")}
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-2 text-sm">{t("controlForm.frequency")} *</label>
            <select
              value={form.frequency}
              onChange={set("frequency")}
              className={inputClass}
            >
              {FREQUENCY_CODES.map((code) => (
                <option key={code} value={code}>{frequencyLabel(code)}</option>
              ))}
            </select>
            {form.frequency === "daily" && (
              <p className="text-xs text-slate-500 mt-2">
                {t("controlForm.dailyHint")}
              </p>
            )}
          </div>

          <div>
            <label className="block text-slate-400 mb-2 text-sm">{t("controlForm.responsible")}</label>
            <input
              list="responsible-options"
              value={form.responsible}
              onChange={set("responsible")}
              placeholder={t("controlForm.responsiblePlaceholder")}
              className={inputClass}
            />
            <datalist id="responsible-options">
              {responsibles.map((r) => <option key={r} value={r} />)}
            </datalist>
          </div>

          <div>
            <label className="block text-slate-400 mb-2 text-sm">{t("controlForm.startDate")} *</label>
            <input
              type="date"
              value={form.start_date}
              onChange={set("start_date")}
              style={{ colorScheme: "dark" }}
              className={inputClass}
            />
          </div>

        </div>

        {scheduleChanged && (
          <div className="mt-6 flex items-start gap-3 bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 text-sm text-amber-200">
            <AlertTriangle size={18} className="mt-0.5 shrink-0" />
            {t("controlForm.rescheduleWarning")}
          </div>
        )}

        <div className="flex justify-end gap-3 mt-8">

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
            className="bg-blue-600 hover:bg-blue-700 px-6 py-3 rounded-xl font-semibold flex items-center gap-2 transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Save size={18} />
            {saving ? t("common.saving") : t("common.save")}
          </button>

        </div>

      </form>

    </div>
  );
}
