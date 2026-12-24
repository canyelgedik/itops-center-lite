import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock3,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import api from "../api";
import { t } from "../i18n";
import {
  STATE_STYLES,
  dueText,
  formatDate,
  formatDateTime,
  formatMonthYear,
  formatPercent,
  formatPeriod,
  monthName,
  stateLabel,
} from "../utils/format";

const COLORS = {
  done: "#10b981",
  na: "#8b5cf6",
  missed: "#ef4444",
  open: "#3b82f6",
  grid: "#1e293b",
  axis: "#64748b",
};

const tooltipProps = {
  contentStyle: {
    background: "#0f172a",
    border: "1px solid #334155",
    borderRadius: 12,
    color: "#e2e8f0",
  },
  labelStyle: { color: "#f8fafc", fontWeight: 600 },
  itemStyle: { color: "#e2e8f0" },
};

function rateTone(th, rate) {
  if (rate === null || rate === undefined) return "text-slate-400";
  if (rate >= th.good) return "text-emerald-400";
  if (rate >= th.warn) return "text-amber-400";
  return "text-red-400";
}

function rateBar(th, rate) {
  if (rate === null || rate === undefined) return "bg-slate-600";
  if (rate >= th.good) return "bg-emerald-500";
  if (rate >= th.warn) return "bg-amber-500";
  return "bg-red-500";
}

function Card({ title, action, children, className = "" }) {
  return (
    <div className={`bg-slate-900 border border-slate-800 rounded-3xl p-6 min-w-0 ${className}`}>
      {(title || action) && (
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-lg font-semibold">{title}</h3>
          {action}
        </div>
      )}
      {children}
    </div>
  );
}

function KpiCard({ icon: Icon, iconClass, label, value, valueClass = "text-white", sub, onClick, children }) {
  const Wrapper = onClick ? "button" : "div";

  return (
    <Wrapper
      onClick={onClick}
      className={`bg-slate-900 border border-slate-800 rounded-3xl p-6 text-left min-w-0 w-full h-full flex flex-col justify-start transition ${
        onClick ? "hover:border-slate-600 hover:bg-slate-800/60 cursor-pointer" : ""
      }`}
    >
      <div className="flex items-start justify-between mb-4">
        <p className="text-slate-400">{label}</p>
        <div className="text-slate-500">
          <Icon size={18} />
        </div>
      </div>
      <p className={`text-4xl font-semibold tracking-tight mb-2 tabular-nums ${valueClass}`}>{value}</p>
      <p className="text-sm text-slate-500">{sub}</p>
      {children}
    </Wrapper>
  );
}

export default function DashboardPage({ refreshKey, onError, appSettings }) {

  const navigate = useNavigate();

  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const th = { good: appSettings?.rate_good ?? 90, warn: appSettings?.rate_warn ?? 70, days: appSettings?.due_soon_days ?? 7 };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    api
      .get("/v2/summary")
      .then((res) => { if (!cancelled) setSummary(res.data); })
      .catch((err) => { if (!cancelled) onError(err, t("dashboard.loadFailed")); })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, [refreshKey]);

  if (loading && !summary) {
    return <div className="text-center text-slate-500 py-20">{t("common.loading")}</div>;
  }

  if (!summary) {
    return <div className="text-center text-slate-400 py-20">{t("dashboard.unavailable")}</div>;
  }

  const { counts, this_month: month, ytd_rate: ytdRate, controls } = summary;

  const trend = summary.trend.map((m) => {
    const [y, mo] = m.month.split("-").map(Number);
    return { ...m, label: formatMonthYear(new Date(y, mo - 1, 1), "short"), short: monthName(mo - 1, "short") };
  });

  const LABELS = {
    done: t("dashboard.series.done"),
    na: t("dashboard.series.na"),
    missed: t("dashboard.series.missed"),
    open: t("dashboard.series.open"),
    rate: t("dashboard.series.rate"),
  };

  const monthBase = month.total - month.na;

  const donutData = [
    { name: LABELS.done, value: month.done, color: COLORS.done },
    { name: LABELS.na, value: month.na, color: COLORS.na },
    { name: LABELS.open, value: month.open, color: COLORS.open },
  ].filter((d) => d.value > 0);

  const maxOpen = Math.max(1, ...summary.by_responsible.map((r) => r.open));

  if (controls.active === 0) {
    return (
      <Card>
        <div className="text-center py-16">
          <ShieldCheck size={48} className="text-blue-400 mx-auto mb-4" />
          <h3 className="text-2xl font-semibold mb-2">{t("dashboard.empty.title")}</h3>
          <p className="text-slate-400 mb-6">
            {t("dashboard.empty.text")}
          </p>
          <Link
            to="/controls"
            className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 px-5 py-3 rounded-xl font-semibold transition"
          >
            {t("dashboard.empty.action")} <ArrowRight size={18} />
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">

      <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-4 gap-6">

        <KpiCard
          icon={TrendingUp}
          iconClass="bg-blue-600"
          label={t("dashboard.kpi.monthRate")}
          value={formatPercent(month.rate)}
          valueClass={rateTone(th, month.rate)}
          sub={
            monthBase > 0
              ? t("dashboard.kpi.monthRateSub", { done: month.done, total: monthBase })
              : t("dashboard.noTasksThisMonth")
          }
        >
          <div className="mt-4 h-1 bg-slate-800 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${rateBar(th, month.rate)}`}
              style={{ width: `${month.rate ?? 0}%` }}
            />
          </div>
        </KpiCard>

        <KpiCard
          icon={AlertTriangle}
          iconClass={counts.overdue > 0 ? "bg-red-600" : "bg-emerald-600"}
          label={t("dashboard.kpi.overdue")}
          value={counts.overdue}
          valueClass={counts.overdue > 0 ? "text-red-400" : "text-emerald-400"}
          sub={t("dashboard.kpi.overdueSub")}
          onClick={() => navigate("/tasks?tab=overdue")}
        />

        <KpiCard
          icon={Clock3}
          iconClass={counts.due_soon > 0 ? "bg-amber-500" : "bg-slate-700"}
          label={t("dashboard.kpi.dueSoon")}
          value={counts.due_soon}
          valueClass={counts.due_soon > 0 ? "text-amber-400" : "text-white"}
          sub={t("dashboard.kpi.dueSoonSub", { count: th.days })}
          onClick={() => navigate("/tasks?tab=due_soon")}
        />

        <KpiCard
          icon={ShieldCheck}
          iconClass="bg-cyan-600"
          label={t("dashboard.kpi.ytdRate")}
          value={formatPercent(ytdRate)}
          valueClass={rateTone(th, ytdRate)}
          sub={t("dashboard.kpi.activeControls", { count: controls.active })}
        />

      </div>

      <div className="grid grid-cols-1 2xl:grid-cols-3 gap-6">

        <Card title={t("dashboard.trendTitle")} className="2xl:col-span-2">
          <div className="h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={trend} margin={{ top: 10, right: 0, left: -15, bottom: 0 }}>
                <CartesianGrid stroke={COLORS.grid} vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke={COLORS.axis}
                  tick={{ fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v, i) => trend[i]?.short ?? v}
                />
                <YAxis
                  yAxisId="count"
                  stroke={COLORS.axis}
                  allowDecimals={false}
                  tick={{ fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  yAxisId="rate"
                  orientation="right"
                  domain={[0, 100]}
                  unit="%"
                  stroke={COLORS.axis}
                  tick={{ fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip {...tooltipProps} cursor={{ fill: "rgba(148,163,184,0.08)" }} />
                <Legend wrapperStyle={{ fontSize: 12, color: "#94a3b8", paddingTop: 8 }} />
                <Bar yAxisId="count" dataKey="done" name={LABELS.done} stackId="a" fill={COLORS.done} />
                <Bar yAxisId="count" dataKey="na" name={LABELS.na} stackId="a" fill={COLORS.na} />
                <Bar yAxisId="count" dataKey="missed" name={LABELS.missed} stackId="a" fill={COLORS.missed} />
                <Bar yAxisId="count" dataKey="open" name={LABELS.open} stackId="a" fill={COLORS.open} radius={[1, 1, 0, 0]} />
                <Line
                  yAxisId="rate"
                  type="linear"
                  dataKey="rate"
                  name={LABELS.rate}
                  stroke="#f8fafc"
                  strokeWidth={2}
                  dot={{ r: 3, fill: "#f8fafc" }}
                  connectNulls
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title={t("dashboard.monthStatus")}>
          {month.total === 0 ? (
            <div className="h-[320px] flex items-center justify-center text-slate-400 text-center">
              {t("dashboard.noTasksThisMonth")}
            </div>
          ) : (
            <>
              <div className="relative h-[230px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={88}
                      outerRadius={96}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {donutData.map((d) => <Cell key={d.name} fill={d.color} />)}
                    </Pie>
                    <Tooltip {...tooltipProps} />
                  </PieChart>
                </ResponsiveContainer>

                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className={`text-3xl font-semibold ${rateTone(th, month.rate)}`}>
                    {formatPercent(month.rate)}
                  </span>
                  <span className="text-xs text-slate-400">{t("dashboard.rateWord")}</span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 mt-4 text-center">
                {[
                  { label: LABELS.done, value: month.done, color: COLORS.done },
                  { label: LABELS.na, value: month.na, color: COLORS.na },
                  { label: LABELS.open, value: month.open, color: COLORS.open },
                ].map((item) => (
                  <div key={item.label} className="bg-slate-800/60 rounded-2xl py-3">
                    <div className="flex items-center justify-center gap-2 text-xs text-slate-400 mb-1">
                      <span className="w-2 h-2 rounded-full" style={{ background: item.color }} />
                      {item.label}
                    </div>
                    <div className="text-xl font-semibold">{item.value}</div>
                  </div>
                ))}
              </div>
            </>
          )}
        </Card>

      </div>

      <div className="grid grid-cols-1 2xl:grid-cols-3 gap-6">

        <Card
          title={t("dashboard.priority")}
          className="2xl:col-span-2"
          action={
            <Link to="/tasks?tab=open" className="text-sm text-blue-400 hover:text-blue-300 flex items-center gap-1">
              {t("common.seeAll")} <ArrowRight size={16} />
            </Link>
          }
        >
          {summary.upcoming.length === 0 ? (
            <div className="flex items-center gap-3 text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-5">
              <CheckCircle2 size={22} /> {t("dashboard.noOpen")}
            </div>
          ) : (
            <div className="divide-y divide-slate-800">
              {summary.upcoming.map((task) => (
                <div key={task.id} className="flex items-center justify-between gap-4 py-3">

                  <div className="flex items-center gap-4 min-w-0">
                    <span className={`shrink-0 px-3 py-1 rounded border text-xs font-semibold whitespace-nowrap ${STATE_STYLES[task.state]}`}>
                      {stateLabel(task.state)}
                    </span>
                    <div className="min-w-0">
                      <p className="font-medium truncate">{task.title}</p>
                      <p className="text-xs text-slate-500 truncate">
                        {formatPeriod(task.period_start, task.period_end, task.frequency)}
                        {" · "}
                        {task.responsible || t("common.unassigned")}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-sm">{formatDate(task.due_date)}</p>
                    <p className={`text-xs ${task.state === "overdue" ? "text-red-400" : "text-slate-500"}`}>
                      {dueText(task.due_date, task.state)}
                    </p>
                  </div>

                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title={t("dashboard.byResponsible")}>
          {summary.by_responsible.length === 0 ? (
            <p className="text-slate-400">{t("dashboard.noOpenShort")}</p>
          ) : (
            <div className="space-y-5">
              {summary.by_responsible.map((r) => (
                <div key={r.responsible || "-"}>
                  <div className="flex items-center justify-between text-sm mb-2">
                    <span className="font-medium truncate">{r.responsible || t("common.unassigned")}</span>
                    <span className="text-slate-400 shrink-0">
                      {t("dashboard.openCount", { count: r.open })}
                      {r.overdue > 0 && <span className="text-red-400"> · {t("dashboard.overdueCount", { count: r.overdue })}</span>}
                    </span>
                  </div>
                  <div className="relative h-2.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="absolute inset-y-0 left-0 bg-blue-500 rounded-full"
                      style={{ width: `${(r.open / maxOpen) * 100}%` }}
                    />
                    <div
                      className="absolute inset-y-0 left-0 bg-red-500 rounded-full"
                      style={{ width: `${(r.overdue / maxOpen) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

      </div>

      <Card
        title={t("dashboard.recentDone")}
        action={
          <Link to="/tasks?tab=done" className="text-sm text-blue-400 hover:text-blue-300 flex items-center gap-1">
            {t("common.seeAll")} <ArrowRight size={16} />
          </Link>
        }
      >
        {summary.recent_done.length === 0 ? (
          <p className="text-slate-400">{t("dashboard.noneDone")}</p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4">
            {summary.recent_done.map((task) => (
              <div key={task.id} className="bg-slate-800/50 border border-slate-800 rounded-2xl p-4 flex items-start gap-3">
                <div className="bg-emerald-500/15 p-2 rounded-xl shrink-0">
                  <CalendarClock size={18} className="text-emerald-400" />
                </div>
                <div className="min-w-0">
                  <p className="font-medium truncate">{task.title}</p>
                  <p className="text-xs text-slate-500">
                    {formatPeriod(task.period_start, task.period_end, task.frequency)}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    {task.completed_by} · {formatDateTime(task.completed_at)}
                  </p>
                  {task.note && (
                    <p className="text-xs text-slate-500 mt-1 truncate" title={task.note}>{task.note}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

    </div>
  );
}
