import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import {
  Bell,
  Check,
  ChevronDown,
  Clock3,
  KeyRound,
  LogOut,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCircle2,
  X,
} from "lucide-react";

import { LANGUAGES, t } from "../i18n";

const PAGE_KEYS = {
  "/": "dashboard",
  "/tasks": "tasks",
  "/controls": "controls",
  "/calendar": "calendar",
  "/settings": "settings",
};

const SEARCH_PAGES = ["/tasks", "/controls", "/calendar"];

export default function Topbar({
  search,
  setSearch,
  overdueCount,
  dueSoonCount,
  onOpenNotifications,
  me,
  onChangePassword,
  onLogout,
  orgName = "IT Ops Center",
  language,
  onChangeLanguage,
}) {

  const location = useLocation();
  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const pageKey = PAGE_KEYS[location.pathname];
  const page = pageKey
    ? { title: t(`pages.${pageKey}.title`), subtitle: t(`pages.${pageKey}.subtitle`) }
    : { title: orgName, subtitle: t("app.tagline") };

  useEffect(() => {
    document.title = `${page.title} · ${orgName}`;
  }, [page.title, orgName]);
  const alertCount = overdueCount + dueSoonCount;
  const displayName = me?.full_name || me?.username || t("common.user");

  const handleSearchChange = (value) => {
    setSearch(value);

    if (value.trim() !== "" && !SEARCH_PAGES.includes(location.pathname)) {
      navigate("/tasks");
    }
  };

  const alarm =
    overdueCount > 0
      ? { tone: "red", icon: ShieldAlert, caption: t("topbar.overdue"), text: t("topbar.taskCount", { count: overdueCount }), tab: "overdue" }
      : dueSoonCount > 0
      ? { tone: "amber", icon: Clock3, caption: t("topbar.dueSoon"), text: t("topbar.taskCount", { count: dueSoonCount }), tab: "due_soon" }
      : { tone: "green", icon: ShieldCheck, caption: t("topbar.status"), text: t("topbar.allClear"), tab: "open" };

  const toneClass = {
    red: "bg-red-500/10 border-red-500/20 hover:bg-red-500/20 text-red-400",
    amber: "bg-amber-500/10 border-amber-500/20 hover:bg-amber-500/20 text-amber-400",
    green: "bg-emerald-500/10 border-emerald-500/20 hover:bg-emerald-500/20 text-emerald-400",
  }[alarm.tone];

  const AlarmIcon = alarm.icon;

  return (
    <div className="sticky top-0 z-50 mb-8">

      <div className="bg-slate-900/80 backdrop-blur-xl border border-slate-800 rounded-3xl px-6 py-5 flex items-center justify-between gap-6 shadow-2xl">

        <div>
          <h1 className="text-3xl font-semibold tracking-tight mb-1 text-white">
            {page.title}
          </h1>
          <p className="text-slate-400">{page.subtitle}</p>
        </div>

        <div className="flex items-center gap-4">

          <div className="relative">

            <Search size={18} className="absolute left-4 top-3.5 text-slate-500" />

            <input
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setSearch("");
              }}
              placeholder={t("topbar.searchPlaceholder")}
              className="bg-slate-800/80 border border-slate-700 rounded-2xl pl-11 pr-10 py-3 outline-none w-[280px] focus:border-blue-500 transition"
            />

            {search && (
              <button
                onClick={() => setSearch("")}
                title={t("topbar.clearSearch")}
                className="absolute right-3 top-3 text-slate-500 hover:text-white transition"
              >
                <X size={18} />
              </button>
            )}

          </div>

          <button
            onClick={() => navigate(`/tasks?tab=${alarm.tab}`)}
            className={`rounded-2xl px-4 py-3 flex items-center gap-3 border transition text-left ${toneClass}`}
          >
            <AlarmIcon size={20} />
            <div>
              <p className="text-xs text-slate-400">{alarm.caption}</p>
              <p className="font-semibold">{alarm.text}</p>
            </div>
          </button>

          <button
            onClick={onOpenNotifications}
            title={t("nav.notifications")}
            className="bg-slate-800 hover:bg-slate-700 border border-slate-700 p-3 rounded-2xl relative transition"
          >
            <Bell size={20} />
            {alertCount > 0 && (
              <span
                className={`absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full text-[11px] font-semibold flex items-center justify-center ${
                  overdueCount > 0 ? "bg-red-500" : "bg-amber-500 text-black"
                }`}
              >
                {alertCount}
              </span>
            )}
          </button>

          <div ref={menuRef} className="relative">

            <button
              onClick={() => setMenuOpen(!menuOpen)}
              className="bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-2xl px-4 py-2 flex items-center gap-4 transition text-left"
            >

              <div className="relative">
                <UserCircle2 size={38} className="text-blue-400" />
                <div className="absolute bottom-0 right-0 w-3 h-3 bg-green-500 rounded border-2 border-slate-800" />
              </div>

              <div>
                <p className="font-semibold">{displayName}</p>
                <p className="text-xs text-slate-400">{t(`roles.${me?.role}.label`)}</p>
              </div>

              <ChevronDown
                size={16}
                className={`text-slate-400 transition ${menuOpen ? "rotate-180" : ""}`}
              />

            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-2 w-64 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">

                <div className="px-4 py-3 border-b border-slate-800">
                  <p className="font-semibold text-white">{displayName}</p>
                  <p className="text-xs text-slate-400">@{me?.username} · {t(`roles.${me?.role}.label`)}</p>
                </div>

                <button
                  onClick={() => {
                    setMenuOpen(false);
                    onChangePassword();
                  }}
                  className="w-full flex items-center gap-3 px-4 py-3 text-slate-200 hover:bg-slate-800 transition text-left"
                >
                  <KeyRound size={18} /> {t("password.change")}
                </button>

                <div className="border-t border-slate-800 px-4 pt-3 pb-1 text-xs uppercase tracking-wider text-slate-500">
                  {t("common.language")}
                </div>

                {LANGUAGES.map((l) => (
                  <button
                    key={l.code}
                    onClick={() => {
                      setMenuOpen(false);
                      onChangeLanguage(l.code);
                    }}
                    className="w-full flex items-center justify-between px-4 py-2.5 text-slate-200 hover:bg-slate-800 transition text-left"
                  >
                    {l.label}
                    {l.code === language && <Check size={16} className="text-blue-400" />}
                  </button>
                ))}

                <button
                  onClick={() => {
                    setMenuOpen(false);
                    onLogout();
                  }}
                  className="w-full flex items-center gap-3 px-4 py-3 text-red-400 hover:bg-slate-800 transition text-left border-t border-slate-800"
                >
                  <LogOut size={18} /> {t("app.logout")}
                </button>

              </div>
            )}

          </div>

        </div>

      </div>

    </div>
  );
}
