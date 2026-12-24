import {
  Bell,
  CalendarDays,
  ClipboardList,
  ExternalLink,
  History,
  LayoutDashboard,
  ListTodo,
  Lock,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";

import { Link, useLocation } from "react-router-dom";

import { t } from "../i18n";
import Signature from "./Signature";

const itemClass =
  "flex items-center gap-4 p-4 rounded-2xl transition-all duration-300 w-full text-left";

const MAIN_LINKS = [
  { icon: LayoutDashboard, label: "nav.dashboard", path: "/" },
  { icon: ListTodo, label: "nav.tasks", path: "/tasks" },
  { icon: ClipboardList, label: "nav.controls", path: "/controls" },
  { icon: CalendarDays, label: "nav.calendar", path: "/calendar" },
];

// Features of the Pro edition, shown locked in Lite.
const PRO_FEATURES = [
  { icon: Users, label: "nav.users" },
  { icon: History, label: "nav.audit" },
];

const SETTINGS_LINK = { icon: Settings, label: "nav.settings", path: "/settings" };

export default function Sidebar({
  onOpenNotifications,
  alertCount = 0,
  isAdmin = false,
  orgName = "IT Ops Center",
  orgSubtitle = "",
  version = "",
  edition = "lite",
  proUrl = "",
}) {

  const location = useLocation();

  const isActive = (path) =>
    path === "/" ? location.pathname === "/" : location.pathname.startsWith(path);

  const renderLink = (item) => {
    const Icon = item.icon;
    const active = isActive(item.path);

    return (
      <Link
        key={item.path}
        to={item.path}
        className={`${itemClass} text-white ${
          active ? "bg-blue-600" : "hover:bg-slate-800"
        }`}
      >
        <Icon size={20} />
        <span className="font-normal whitespace-nowrap">{t(item.label)}</span>
      </Link>
    );
  };

  return (
    <aside className="w-72 shrink-0 sticky top-0 h-screen overflow-y-auto bg-slate-900 border-r border-slate-800 p-6 flex flex-col">

      <div className="flex items-center gap-4 mb-10">

        <div className="bg-blue-600 p-3 rounded-2xl shrink-0">
          <ShieldCheck size={28} className="text-white" />
        </div>

        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-white truncate" title={orgName}>{orgName}</h1>
          {orgSubtitle && (
            <p className="text-slate-400 text-sm truncate" title={orgSubtitle}>{orgSubtitle}</p>
          )}
        </div>

      </div>

      <nav className="space-y-2">

        {MAIN_LINKS.map(renderLink)}

        <button
          onClick={onOpenNotifications}
          className={`${itemClass} text-white hover:bg-slate-800`}
        >
          <Bell size={20} />
          <span className="font-normal flex-1 whitespace-nowrap">{t("nav.notifications")}</span>
          {alertCount > 0 && (
            <span className="bg-red-500 text-xs font-semibold rounded-full px-2 py-0.5">{alertCount}</span>
          )}
        </button>

        {isAdmin && (
          <>
            <p className="text-xs uppercase tracking-wider text-slate-500 px-4 pt-6 pb-1">{t("nav.admin")}</p>
            {PRO_FEATURES.map((item) => {
              const Icon = item.icon;
              return (
                <a
                  key={item.label}
                  href={proUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={t("pro.lockedHint")}
                  className={`${itemClass} text-slate-500 hover:bg-slate-800 hover:text-slate-300`}
                >
                  <Icon size={20} />
                  <span className="font-normal flex-1 whitespace-nowrap">{t(item.label)}</span>
                  <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-blue-400">
                    <Lock size={12} /> Pro
                  </span>
                </a>
              );
            })}
          </>
        )}

        <div className="pt-4">
          {renderLink(SETTINGS_LINK)}
        </div>

      </nav>

      <div className="mt-auto pt-6">
        {proUrl && (
          <a
            href={proUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="block mb-4 rounded-2xl border border-blue-500/30 bg-blue-600/10 hover:bg-blue-600/20 p-4 transition"
          >
            <span className="flex items-center gap-2 text-sm font-semibold text-white">
              <Sparkles size={16} className="text-blue-400" /> {t("pro.upgradeTitle")}
              <ExternalLink size={14} className="ml-auto text-slate-400" />
            </span>
            <span className="block text-xs text-slate-400 mt-1">{t("pro.upgradeText")}</span>
          </a>
        )}
        <div className="border-t border-slate-800 pt-4 flex items-center gap-3 text-xs">
          <Signature placement="above" />
          <span className="text-slate-500">IT Ops Center {edition === "lite" ? "Lite" : ""}{version ? ` v${version}` : ""}</span>
        </div>
      </div>

    </aside>
  );
}
