import { useEffect, useState } from "react";
import { Building2, KeyRound, Languages, ListChecks, Save, Server, ShieldCheck, User } from "lucide-react";

import api from "../api";
import { LANGUAGES, t } from "../i18n";
import { formatDateTime, formatPercent } from "../utils/format";
import { roleLabel } from "../utils/roles";

const GROUPS = {
  rules: ["due_soon_days", "lookahead_months", "rate_good", "rate_warn"],
  security: ["token_hours", "lockout_attempts", "lockout_minutes"],
  org: ["org_name", "org_subtitle", "default_language"],
};

const LIMITS = {
  due_soon_days: [1, 60],
  lookahead_months: [1, 12],
  rate_good: [1, 100],
  rate_warn: [0, 99],
  token_hours: [1, 72],
  lockout_attempts: [0, 20],
  lockout_minutes: [1, 240],
};

const LOGIN_RESULT_STYLE = {
  login: "text-emerald-300",
  login_failed: "text-red-300",
  login_blocked: "text-red-300",
};

const inputClass =
  "bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white outline-none focus:border-blue-500 transition";

function Section({ icon: Icon, title, description, children, footer }) {
  return (
    <section className="bg-slate-900 border border-slate-800 rounded-3xl p-6">
      <div className="flex items-start gap-4 mb-6">
        <div className="bg-slate-800 p-3 rounded-2xl">
          <Icon size={20} className="text-blue-300" />
        </div>
        <div>
          <h2 className="text-xl font-semibold">{title}</h2>
          <p className="text-sm text-slate-400">{description}</p>
        </div>
      </div>
      {children}
      {footer && (
        <div className="flex items-center justify-end gap-4 mt-6 pt-5 border-t border-slate-800">
          {footer}
        </div>
      )}
    </section>
  );
}

function NumberField({ label, help, value, onChange, field, suffix }) {
  const [min, max] = LIMITS[field];
  const invalid = value === "" || !Number.isInteger(value) || value < min || value > max;

  return (
    <div>
      <label className="block text-sm text-slate-400 mb-2">{label}</label>
      <div className="flex items-center gap-3">
        <input
          type="number"
          min={min}
          max={max}
          value={value}
          onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))}
          className={`${inputClass} w-28 ${invalid ? "border-red-500" : ""}`}
        />
        {suffix && <span className="text-sm text-slate-400">{suffix}</span>}
      </div>
      <p className={`text-xs mt-2 ${invalid ? "text-red-400" : "text-slate-500"}`}>
        {invalid ? t("settings.rangeError", { min, max }) : help}
      </p>
    </div>
  );
}

function formatUptime(seconds) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return t("settings.uptime.days", { days, hours });
  if (hours > 0) return t("settings.uptime.hours", { hours, minutes });
  return t("settings.uptime.minutes", { minutes });
}

export default function SettingsPage({
  me,
  isAdmin,
  refreshKey,
  onChanged,
  showToast,
  onError,
  onChangePassword,
  language,
  onChangeLanguage,
}) {

  const [fullName, setFullName] = useState(me?.full_name || "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [logins, setLogins] = useState([]);

  const [saved, setSaved] = useState(null);
  const [defaults, setDefaults] = useState(null);
  const [form, setForm] = useState(null);
  const [savingGroup, setSavingGroup] = useState("");
  const [system, setSystem] = useState(null);

  useEffect(() => {
    setFullName(me?.full_name || "");
  }, [me?.full_name]);

  useEffect(() => {
    api
      .get("/v2/me/logins")
      .then((res) => setLogins(res.data))
      .catch((err) => onError(err, t("settings.loginsFailed")));
  }, [refreshKey]);

  useEffect(() => {
    if (!isAdmin) return;

    Promise.all([api.get("/v2/settings"), api.get("/v2/system")])
      .then(([settingsRes, systemRes]) => {
        setSaved(settingsRes.data.values);
        setForm(settingsRes.data.values);
        setDefaults(settingsRes.data.defaults);
        setSystem(systemRes.data);
      })
      .catch((err) => onError(err, t("settings.loadFailed")));
  }, [isAdmin, refreshKey]);

  const saveProfile = async () => {
    setSavingProfile(true);
    try {
      await api.put("/v2/me", { full_name: fullName });
      showToast(t("settings.profileSaved"));
      onChanged();
    } catch (err) {
      onError(err, t("settings.profileFailed"));
    } finally {
      setSavingProfile(false);
    }
  };

  const setField = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));

  const isDirty = (group) => form && saved && GROUPS[group].some((k) => form[k] !== saved[k]);

  const isValid = (group) =>
    form &&
    GROUPS[group].every((k) => {
      if (!LIMITS[k]) return k !== "org_name" || String(form[k]).trim() !== "";
      const [min, max] = LIMITS[k];
      return Number.isInteger(form[k]) && form[k] >= min && form[k] <= max;
    }) &&
    (group !== "rules" || form.rate_warn < form.rate_good);

  const resetGroup = (group) =>
    setForm((f) => ({ ...f, ...Object.fromEntries(GROUPS[group].map((k) => [k, defaults[k]])) }));

  const saveGroup = async (group) => {
    setSavingGroup(group);
    try {
      const payload = Object.fromEntries(GROUPS[group].map((k) => [k, form[k]]));
      const res = await api.put("/v2/settings", payload);
      setSaved(res.data.values);
      setForm(res.data.values);
      showToast(t("settings.saved"));
      onChanged();
    } catch (err) {
      onError(err, t("settings.saveFailed"));
    } finally {
      setSavingGroup("");
    }
  };

  const groupFooter = (group) => (
    <>
      <button
        type="button"
        onClick={() => resetGroup(group)}
        className="text-sm text-slate-400 hover:text-white transition"
      >
        {t("settings.resetDefaults")}
      </button>
      <button
        type="button"
        disabled={!isDirty(group) || !isValid(group) || savingGroup === group}
        onClick={() => saveGroup(group)}
        className="bg-blue-600 hover:bg-blue-700 px-5 py-2.5 rounded-xl font-semibold flex items-center gap-2 transition disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <Save size={16} />
        {savingGroup === group ? t("common.saving") : t("common.save")}
      </button>
    </>
  );

  const profileDirty = fullName.trim() !== (me?.full_name || "");

  return (
    <div className="space-y-6 max-w-5xl">

      <Section
        icon={User}
        title={t("settings.profile.title")}
        description={t("settings.profile.description")}
        footer={
          <button
            type="button"
            disabled={!profileDirty || savingProfile}
            onClick={saveProfile}
            className="bg-blue-600 hover:bg-blue-700 px-5 py-2.5 rounded-xl font-semibold flex items-center gap-2 transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Save size={16} />
            {savingProfile ? t("common.saving") : t("common.save")}
          </button>
        }
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-4 gap-5">

          <div>
            <label className="block text-sm text-slate-400 mb-2">{t("users.fullName")}</label>
            <input
              value={fullName}
              maxLength={100}
              onChange={(e) => setFullName(e.target.value)}
              className={`${inputClass} w-full`}
            />
          </div>

          <div>
            <label className="block text-sm text-slate-400 mb-2">{t("settings.profile.usernameRole")}</label>
            <p className="py-2.5">
              @{me?.username} <span className="text-slate-500">·</span> {roleLabel(me?.role)}
            </p>
          </div>

          <div>
            <label className="block text-sm text-slate-400 mb-2">{t("login.password")}</label>
            <button
              type="button"
              onClick={onChangePassword}
              className="bg-slate-800 hover:bg-slate-700 border border-slate-700 px-4 py-2.5 rounded-xl flex items-center gap-2 transition"
            >
              <KeyRound size={16} /> {t("password.change")}
            </button>
          </div>

          <div>
            <label className="block text-sm text-slate-400 mb-2">{t("common.language")}</label>
            <select
              value={language}
              onChange={(e) => onChangeLanguage(e.target.value)}
              className={`${inputClass} w-full`}
            >
              {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
            </select>
          </div>

        </div>

        <h3 className="text-sm text-slate-400 mt-8 mb-3">{t("settings.profile.recentLogins")}</h3>

        {logins.length === 0 ? (
          <p className="text-sm text-slate-500">{t("settings.profile.noLogins")}</p>
        ) : (
          <div className="divide-y divide-slate-800 text-sm">
            {logins.map((l, i) => {
              const result = { label: t(`settings.loginResult.${l.action}`), className: LOGIN_RESULT_STYLE[l.action] || "" };
              return (
                <div key={i} className="grid grid-cols-3 py-2">
                  <span className="text-slate-300">{formatDateTime(l.at)}</span>
                  <span className={result.className}>{result.label}</span>
                  <span className="text-slate-500 font-mono text-xs self-center">{l.ip || "-"}</span>
                </div>
              );
            })}
          </div>
        )}
      </Section>

      {isAdmin && form && (
        <>

          <Section
            icon={ListChecks}
            title={t("settings.rules.title")}
            description={t("settings.rules.description")}
            footer={groupFooter("rules")}
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

              <NumberField
                field="due_soon_days"
                label={t("settings.rules.dueSoon")}
                suffix={t("settings.rules.dueSoonSuffix")}
                help={t("settings.rules.dueSoonHelp")}
                value={form.due_soon_days}
                onChange={setField("due_soon_days")}
              />

              <NumberField
                field="lookahead_months"
                label={t("settings.rules.lookahead")}
                suffix={t("settings.rules.lookaheadSuffix")}
                help={t("settings.rules.lookaheadHelp")}
                value={form.lookahead_months}
                onChange={setField("lookahead_months")}
              />

              <NumberField
                field="rate_good"
                label={t("settings.rules.green")}
                suffix={t("settings.rules.percentSuffix")}
                help={t("settings.rules.greenHelp")}
                value={form.rate_good}
                onChange={setField("rate_good")}
              />

              <NumberField
                field="rate_warn"
                label={t("settings.rules.amber")}
                suffix={t("settings.rules.percentSuffix")}
                help={t("settings.rules.amberHelp")}
                value={form.rate_warn}
                onChange={setField("rate_warn")}
              />

            </div>

            <div className="flex flex-wrap items-center gap-3 mt-6 text-sm">
              <span className="text-slate-400">{t("settings.rules.preview")}:</span>
              <span className="px-3 py-1 rounded border bg-emerald-500/15 text-emerald-300 border-emerald-500/30">
                {t("settings.rules.andAbove", { value: formatPercent(form.rate_good) })}
              </span>
              <span className="px-3 py-1 rounded border bg-amber-500/15 text-amber-300 border-amber-500/30">
                {formatPercent(form.rate_warn)} – {formatPercent(Number(form.rate_good) - 1)}
              </span>
              <span className="px-3 py-1 rounded border bg-red-500/15 text-red-300 border-red-500/30">
                {t("settings.rules.below", { value: formatPercent(form.rate_warn) })}
              </span>
              {Number.isInteger(form.rate_warn) && Number.isInteger(form.rate_good) && form.rate_warn >= form.rate_good && (
                <span className="text-red-400">{t("errors.rate_thresholds_invalid")}</span>
              )}
            </div>
          </Section>

          <Section
            icon={ShieldCheck}
            title={t("settings.security.title")}
            description={t("settings.security.description")}
            footer={groupFooter("security")}
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">

              <NumberField
                field="token_hours"
                label={t("settings.security.tokenHours")}
                suffix={t("settings.security.hoursSuffix")}
                help={t("settings.security.tokenHoursHelp")}
                value={form.token_hours}
                onChange={setField("token_hours")}
              />

              <NumberField
                field="lockout_attempts"
                label={t("settings.security.lockoutAttempts")}
                suffix={t("settings.security.attemptsSuffix")}
                help={t("settings.security.lockoutAttemptsHelp")}
                value={form.lockout_attempts}
                onChange={setField("lockout_attempts")}
              />

              <NumberField
                field="lockout_minutes"
                label={t("settings.security.lockoutMinutes")}
                suffix={t("settings.security.minutesSuffix")}
                help={t("settings.security.lockoutMinutesHelp")}
                value={form.lockout_minutes}
                onChange={setField("lockout_minutes")}
              />

            </div>
          </Section>

          <Section
            icon={Building2}
            title={t("settings.org.title")}
            description={t("settings.org.description")}
            footer={groupFooter("org")}
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">

              <div>
                <label className="block text-sm text-slate-400 mb-2">{t("settings.org.name")}</label>
                <input
                  value={form.org_name}
                  maxLength={60}
                  onChange={(e) => setField("org_name")(e.target.value)}
                  className={`${inputClass} w-full ${String(form.org_name).trim() === "" ? "border-red-500" : ""}`}
                />
              </div>

              <div>
                <label className="block text-sm text-slate-400 mb-2">{t("settings.org.subtitle")}</label>
                <input
                  value={form.org_subtitle}
                  maxLength={80}
                  placeholder={t("app.tagline")}
                  onChange={(e) => setField("org_subtitle")(e.target.value)}
                  className={`${inputClass} w-full`}
                />
                <p className="text-xs mt-2 text-slate-500">{t("settings.org.subtitleHelp")}</p>
              </div>

              <div>
                <label className="block text-sm text-slate-400 mb-2 flex items-center gap-2">
                  <Languages size={14} /> {t("settings.org.defaultLanguage")}
                </label>
                <select
                  value={form.default_language}
                  onChange={(e) => setField("default_language")(e.target.value)}
                  className={`${inputClass} w-full`}
                >
                  {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
                </select>
                <p className="text-xs mt-2 text-slate-500">{t("settings.org.defaultLanguageHelp")}</p>
              </div>

            </div>
          </Section>

          {system && (
            <Section
              icon={Server}
              title={t("settings.system.title")}
              description={t("settings.system.description")}
            >
              <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-3 text-sm">
                {[
                  [t("settings.system.version"), system.app_version],
                  ["PostgreSQL", system.pg_version],
                  [t("settings.system.dbSize"), system.db_size],
                  [t("settings.system.serverTime"), formatDateTime(system.db_time)],
                  [t("settings.system.timezone"), system.timezone],
                  [t("settings.system.users"), t("settings.system.activeOfTotal", { active: system.users_active, total: system.users_total })],
                  [t("settings.system.controls"), t("settings.system.activeOfTotal", { active: system.controls_active, total: system.controls_total })],
                  [t("settings.system.tasks"), system.tasks_total],
                  [t("settings.system.auditEntries"), system.audit_total],
                  [t("settings.system.uptime"), formatUptime(system.uptime_seconds)],
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between border-b border-slate-800 pb-2">
                    <dt className="text-slate-400">{label}</dt>
                    <dd className="text-slate-200">{value}</dd>
                  </div>
                ))}
              </dl>
            </Section>
          )}

        </>
      )}

    </div>
  );
}
