import { useEffect, useState } from "react";
import { KeyRound, X } from "lucide-react";

import api from "../api";
import { t } from "../i18n";

const inputClass =
  "w-full bg-slate-800 border border-slate-700 rounded-2xl px-4 py-3 text-white outline-none focus:border-blue-500 transition";

const EMPTY = { current: "", next: "", repeat: "" };

export default function ChangePasswordModal({ open, onClose, onChanged, onError }) {

  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(EMPTY);
      setSaving(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const handleKey = (e) => {
      if (e.key === "Escape") onClose();
    };

    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const tooShort = form.next.length > 0 && form.next.length < 8;
  const mismatch = form.repeat.length > 0 && form.next !== form.repeat;
  const canSubmit = !saving && form.current !== "" && form.next.length >= 8 && form.next === form.repeat;

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSaving(true);

    try {
      const res = await api.post("/v2/me/password", {
        current_password: form.current,
        new_password: form.next,
      });
      onChanged(res.data.token, res.data.user);
    } catch (err) {
      onError(err, t("password.changeFailed"));
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">

      <div onClick={onClose} className="absolute inset-0 bg-black/70 backdrop-blur-sm" />

      <form
        onSubmit={submit}
        className="relative z-10 w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl p-8 text-white"
      >

        <div className="flex items-start justify-between mb-6">

          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-blue-500/15">
              <KeyRound size={22} className="text-blue-300" />
            </div>
            <h2 className="text-2xl font-semibold">{t("password.change")}</h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="bg-slate-800 hover:bg-slate-700 p-2 rounded-xl transition"
          >
            <X size={18} />
          </button>

        </div>

        <div className="space-y-4">

          <div>
            <label className="block text-sm text-slate-400 mb-2">{t("password.current")}</label>
            <input
              type="password"
              autoFocus
              autoComplete="current-password"
              value={form.current}
              onChange={set("current")}
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-sm text-slate-400 mb-2">{t("password.new")}</label>
            <input
              type="password"
              autoComplete="new-password"
              value={form.next}
              onChange={set("next")}
              className={inputClass}
            />
            {tooShort && <p className="text-xs text-red-400 mt-2">{t("password.tooShort")}</p>}
          </div>

          <div>
            <label className="block text-sm text-slate-400 mb-2">{t("password.repeatNew")}</label>
            <input
              type="password"
              autoComplete="new-password"
              value={form.repeat}
              onChange={set("repeat")}
              className={inputClass}
            />
            {mismatch && <p className="text-xs text-red-400 mt-2">{t("password.mismatch")}</p>}
          </div>

        </div>

        <p className="text-xs text-slate-500 mt-4">
          {t("password.otherSessionsEnd")}
        </p>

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
            className="bg-blue-600 hover:bg-blue-700 px-5 py-3 rounded-xl font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {saving ? t("common.saving") : t("password.submit")}
          </button>

        </div>

      </form>

    </div>
  );
}
