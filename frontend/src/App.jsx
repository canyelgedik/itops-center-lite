import { useEffect, useRef, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import api, { errorMessage } from "./api";
import { LANGUAGES, getLanguage, hasStoredLanguage, setLanguage, t } from "./i18n";
import { hasRole } from "./utils/roles";

import Sidebar from "./components/Sidebar";
import Topbar from "./components/Topbar";
import Toast from "./components/Toast";
import NotificationDrawer from "./components/NotificationDrawer";
import ChangePasswordModal from "./components/ChangePasswordModal";
import Signature from "./components/Signature";

import DashboardPage from "./pages/DashboardPage";
import TasksPage from "./pages/TasksPage";
import ControlsPage from "./pages/ControlsPage";
import CalendarPage from "./pages/CalendarPage";
import SettingsPage from "./pages/SettingsPage";

const DEFAULT_APP_SETTINGS = {
  org_name: "IT Ops Center",
  org_subtitle: "",
  default_language: "en",
  due_soon_days: 7,
  rate_good: 90,
  rate_warn: 70,
  app_version: "",
  edition: "lite",
  max_controls: 15,
  pro_url: "https://canyelgedik.gumroad.com/l/itops-center",
};

export default function App() {

  const [token, setToken] = useState(localStorage.getItem("token") || "");
  const [me, setMe] = useState(null);
  const [appSettings, setAppSettings] = useState(DEFAULT_APP_SETTINGS);
  const [lang, setLang] = useState(getLanguage());
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const [toast, setToast] = useState({ open: false, message: "", type: "success" });
  const toastTimer = useRef(null);

  const [search, setSearch] = useState("");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [openTasks, setOpenTasks] = useState([]);

  const alertTasks = openTasks.filter((task) => task.state === "overdue" || task.state === "due_soon");
  const overdueCount = alertTasks.filter((task) => task.state === "overdue").length;
  const dueSoonCount = alertTasks.length - overdueCount;

  const subtitle = appSettings.org_subtitle || t("app.tagline");

  const showToast = (message, type = "success") => {
    clearTimeout(toastTimer.current);
    setToast({ open: true, message, type });
    toastTimer.current = setTimeout(() => {
      setToast((current) => ({ ...current, open: false }));
    }, 3000);
  };

  const changeLanguage = (code) => {
    setLang(setLanguage(code, { remember: true }));
  };

  const logout = (message = t("app.loggedOut"), type = "success") => {
    localStorage.removeItem("token");
    setToken("");
    setMe(null);
    setSearch("");
    setOpenTasks([]);
    setNotificationsOpen(false);
    setPasswordOpen(false);
    showToast(message, type);
  };

  const handleError = (err, fallback) => {
    if (err?.response?.status === 401) {
      logout(t("app.sessionExpired"), "error");
      return;
    }

    showToast(errorMessage(err, fallback), "error");
  };

  const refresh = () => setRefreshKey((k) => k + 1);

  useEffect(() => {
    api
      .get("/settings/public")
      .then((res) => {
        const values = { ...DEFAULT_APP_SETTINGS, ...res.data };
        setAppSettings(values);

        // Until a user picks a language on this browser, follow the organisation default.
        if (!hasStoredLanguage() && values.default_language !== getLanguage()) {
          setLang(setLanguage(values.default_language));
        }
      })
      .catch(() => {});
  }, [refreshKey]);

  useEffect(() => {
    if (!token) return;

    api
      .get("/v2/me")
      .then((res) => setMe(res.data))
      .catch((err) => handleError(err, t("app.loadUserFailed")));
  }, [token, refreshKey]);

  useEffect(() => {
    if (!token) return;

    api
      .get("/v2/tasks", { params: { state: "open" } })
      .then((res) => setOpenTasks(res.data))
      .catch((err) => handleError(err, t("notifications.loadFailed")));
  }, [token, refreshKey]);

  const login = async (e) => {
    e.preventDefault();

    try {
      const res = await api.post("/login", { username, password });
      localStorage.setItem("token", res.data.token);
      setMe(res.data.user);
      setToken(res.data.token);
      setPassword("");
      showToast(t("login.success"));
    } catch (err) {
      if (err?.response?.status === 429) {
        showToast(errorMessage(err, t("errors.too_many_requests")), "error");
      } else {
        showToast(t("errors.invalid_credentials"), "error");
      }
    }
  };

  const passwordChanged = (newToken, user) => {
    localStorage.setItem("token", newToken);
    setToken(newToken);
    setMe(user);
    setPasswordOpen(false);
    showToast(t("password.changed"));
  };

  const toastElement = (
    <Toast
      open={toast.open}
      setOpen={(value) => setToast((current) => ({ ...current, open: value }))}
      message={toast.message}
      type={toast.type}
    />
  );

  if (!token) {
    return (
      <>
        {toastElement}

        <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center">

          <form
            onSubmit={login}
            className="bg-slate-900 border border-slate-800 rounded-3xl p-10 w-full max-w-md"
          >

            <h1 className="text-3xl font-semibold text-white mb-2 text-center">{appSettings.org_name}</h1>
            <p className="text-slate-400 text-center mb-8">{subtitle}</p>

            <div className="space-y-4">

              <input
                placeholder={t("login.username")}
                value={username}
                autoFocus
                autoComplete="username"
                onChange={(e) => setUsername(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-2xl px-4 py-4 text-white outline-none focus:border-blue-500 transition"
              />

              <input
                type="password"
                placeholder={t("login.password")}
                value={password}
                autoComplete="current-password"
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-2xl px-4 py-4 text-white outline-none focus:border-blue-500 transition"
              />

              <button
                type="submit"
                className="w-full bg-blue-600 hover:bg-blue-700 rounded-2xl py-4 text-white font-semibold transition"
              >
                {t("login.submit")}
              </button>

            </div>

          </form>

          <div className="flex items-center gap-4 mt-6">
            <div className="flex gap-1 text-xs">
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => changeLanguage(l.code)}
                  className={`px-2.5 py-1 rounded border transition ${
                    l.code === lang
                      ? "border-slate-600 text-white"
                      : "border-transparent text-slate-500 hover:text-slate-300"
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
            <Signature placement="below" />
          </div>

        </div>
      </>
    );
  }

  if (!me) {
    return (
      <>
        {toastElement}
        <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-500">
          {t("common.loading")}
        </div>
      </>
    );
  }

  const isAdmin = hasRole(me, "admin");

  const pageProps = {
    search,
    refreshKey,
    onChanged: refresh,
    showToast,
    onError: handleError,
    me,
    appSettings,
    canOperate: hasRole(me, "operator"),
    canEdit: hasRole(me, "editor"),
    isAdmin,
  };

  return (
    <BrowserRouter key={lang}>

      {toastElement}

      <NotificationDrawer
        open={notificationsOpen}
        setOpen={setNotificationsOpen}
        tasks={alertTasks}
        dueSoonDays={appSettings.due_soon_days}
      />

      <ChangePasswordModal
        open={passwordOpen}
        onClose={() => setPasswordOpen(false)}
        onChanged={passwordChanged}
        onError={handleError}
      />

      <div className="min-h-screen bg-slate-950 text-white flex">

        <Sidebar
          onOpenNotifications={() => setNotificationsOpen(true)}
          alertCount={alertTasks.length}
          isAdmin={isAdmin}
          orgName={appSettings.org_name}
          orgSubtitle={subtitle}
          version={appSettings.app_version}
          edition={appSettings.edition}
          proUrl={appSettings.pro_url}
        />

        <main className="flex-1 min-w-0 p-8 overflow-y-auto">

          <Topbar
            search={search}
            setSearch={setSearch}
            overdueCount={overdueCount}
            dueSoonCount={dueSoonCount}
            onOpenNotifications={() => setNotificationsOpen(true)}
            me={me}
            onChangePassword={() => setPasswordOpen(true)}
            onLogout={() => logout()}
            orgName={appSettings.org_name}
            language={lang}
            onChangeLanguage={changeLanguage}
          />

          <Routes>
            <Route path="/" element={<DashboardPage {...pageProps} />} />
            <Route path="/tasks" element={<TasksPage {...pageProps} />} />
            <Route path="/controls" element={<ControlsPage {...pageProps} />} />
            <Route path="/calendar" element={<CalendarPage {...pageProps} />} />
            <Route
              path="/settings"
              element={
                <SettingsPage
                  {...pageProps}
                  onChangePassword={() => setPasswordOpen(true)}
                  language={lang}
                  onChangeLanguage={changeLanguage}
                />
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>

        </main>

      </div>

    </BrowserRouter>
  );
}
