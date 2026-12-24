import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Archive, ArchiveRestore, ListChecks, Pencil, Plus } from "lucide-react";

import api from "../api";
import ControlFormModal from "../components/ControlFormModal";
import { compareText, includesText, t } from "../i18n";
import { dueText, formatDate, formatDateTime, frequencyLabel } from "../utils/format";

const uniqueSorted = (values) =>
  [...new Set(values.filter(Boolean))].sort(compareText);

export default function ControlsPage({ search, refreshKey, onChanged, showToast, onError, canEdit, appSettings }) {

  const navigate = useNavigate();

  const [controls, setControls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showArchived, setShowArchived] = useState(false);
  const [modal, setModal] = useState({ open: false, control: null });

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    api
      .get("/v2/controls", { params: { include_inactive: showArchived } })
      .then((res) => { if (!cancelled) setControls(res.data); })
      .catch((err) => { if (!cancelled) onError(err, t("controls.loadFailed")); })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, [refreshKey, showArchived]);

  const categories = useMemo(() => uniqueSorted(controls.map((c) => c.category)), [controls]);
  const responsibles = useMemo(() => uniqueSorted(controls.map((c) => c.responsible)), [controls]);

  const visible = useMemo(() => {
    const term = search.trim();
    if (!term) return controls;

    return controls.filter((c) =>
      [c.title, c.description, c.category, c.reference, c.responsible, frequencyLabel(c.frequency)]
        .some((v) => includesText(v, term))
    );
  }, [controls, search]);

  const activeCount = controls.filter((c) => c.active).length;

  const closeModal = () => setModal({ open: false, control: null });

  const save = async (form) => {
    try {
      if (modal.control) {
        await api.put(`/v2/controls/${modal.control.id}`, form);
        showToast(t("controls.updated"));
      } else {
        const res = await api.post("/v2/controls", form);
        showToast(t("controls.created", { count: res.data.tasks_created }));
      }

      closeModal();
      onChanged();
      return true;

    } catch (err) {
      onError(err, t("controls.saveFailed"));
      return false;
    }
  };

  const archive = async (control) => {
    const ok = window.confirm(t("controls.archiveConfirm", { title: control.title }));
    if (!ok) return;

    try {
      await api.delete(`/v2/controls/${control.id}`);
      showToast(t("controls.archived"));
      onChanged();
    } catch (err) {
      onError(err, t("controls.archiveFailed"));
    }
  };

  const restore = async (control) => {
    try {
      await api.put(`/v2/controls/${control.id}`, { active: true });
      showToast(t("controls.restored"));
      onChanged();
    } catch (err) {
      onError(err, t("controls.restoreFailed"));
    }
  };

  return (
    <>

      <ControlFormModal
        open={modal.open}
        control={modal.control}
        categories={categories}
        responsibles={responsibles}
        onClose={closeModal}
        onSave={save}
      />

      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4 mb-6 flex flex-wrap items-center justify-between gap-4">

        <p className="text-slate-400 text-sm px-2">
          {t("controls.activeCount", { count: activeCount })}
          {showArchived && ` · ${t("controls.archivedCount", { count: controls.length - activeCount })}`}
          {appSettings?.edition === "lite" && (
            <>
              {" · "}
              <a
                href={appSettings.pro_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-400 hover:text-blue-300"
                title={t("pro.unlimitedControls")}
              >
                {t("pro.controlLimit", { count: activeCount, max: appSettings.max_controls })}
              </a>
            </>
          )}
        </p>

        <div className="flex items-center gap-4">

          <label className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="w-4 h-4 accent-blue-600"
            />
            {t("controls.showArchived")}
          </label>

          <button
            onClick={() => setModal({ open: true, control: null })}
            className={`${canEdit ? "" : "hidden "}bg-blue-600 hover:bg-blue-700 px-5 py-2.5 rounded-xl font-semibold flex items-center gap-2 transition`}
          >
            <Plus size={18} /> {t("controlForm.newTitle")}
          </button>

        </div>

      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden">

        <div
          className="overflow-x-auto"
          style={{ scrollbarWidth: "thin", scrollbarColor: "#334155 #0f172a" }}
        >

          <table className="w-full text-sm">

            <thead className="bg-slate-800 text-slate-300">
              <tr>
                <th className="text-left px-4 py-3 font-semibold">{t("controls.col.control")}</th>
                <th className="text-left px-4 py-3 font-semibold">{t("controls.col.category")}</th>
                <th className="text-left px-4 py-3 font-semibold">{t("controls.col.reference")}</th>
                <th className="text-left px-4 py-3 font-semibold">{t("controls.col.frequency")}</th>
                <th className="text-left px-4 py-3 font-semibold">{t("controls.col.responsible")}</th>
                <th className="text-left px-4 py-3 font-semibold">{t("controls.col.nextDue")}</th>
                <th className="text-left px-4 py-3 font-semibold">{t("controls.col.status")}</th>
                <th className="text-left px-4 py-3 font-semibold">{t("controls.col.lastDone")}</th>
                <th className="text-right px-4 py-3 font-semibold">{t("common.actions")}</th>
              </tr>
            </thead>

            <tbody>

              {visible.map((c) => (
                <tr
                  key={c.id}
                  className={`border-b border-slate-800 hover:bg-slate-800/40 transition ${c.active ? "" : "opacity-60"}`}
                >

                  <td className="px-4 py-3">
                    <div className="font-medium">{c.title}</div>
                    {c.description && (
                      <div className="text-xs text-slate-500 max-w-[320px] truncate" title={c.description}>
                        {c.description}
                      </div>
                    )}
                  </td>

                  <td className="px-4 py-3 whitespace-nowrap text-slate-300">{c.category || "-"}</td>

                  <td className="px-4 py-3 whitespace-nowrap text-slate-300">{c.reference || "-"}</td>

                  <td className="px-4 py-3 whitespace-nowrap text-slate-300">{frequencyLabel(c.frequency)}</td>

                  <td className="px-4 py-3 whitespace-nowrap text-slate-300">{c.responsible || "-"}</td>

                  <td className="px-4 py-3 whitespace-nowrap">
                    {c.next_due ? (
                      <>
                        <div>{formatDate(c.next_due)}</div>
                        <div className="text-xs text-slate-500">{dueText(c.next_due, "pending")}</div>
                      </>
                    ) : (
                      <span className="text-slate-600">-</span>
                    )}
                  </td>

                  <td className="px-4 py-3 whitespace-nowrap">
                    {!c.active ? (
                      <span className="px-3 py-1 rounded border text-xs font-semibold bg-slate-500/15 text-slate-300 border-slate-500/30">
                        {t("controls.statusArchived")}
                      </span>
                    ) : c.overdue_count > 0 ? (
                      <span className="px-3 py-1 rounded border text-xs font-semibold bg-red-500/15 text-red-300 border-red-500/30">
                        {t("dashboard.overdueCount", { count: c.overdue_count })}
                      </span>
                    ) : (
                      <span className="px-3 py-1 rounded border text-xs font-semibold bg-emerald-500/15 text-emerald-300 border-emerald-500/30">
                        {t("controls.statusOk")}
                      </span>
                    )}
                  </td>

                  <td className="px-4 py-3 whitespace-nowrap text-slate-400">
                    {formatDateTime(c.last_completed_at)}
                  </td>

                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">

                      <button
                        onClick={() => navigate(`/tasks?tab=all&control=${c.id}`)}
                        title={t("controls.showTasks")}
                        className="bg-slate-800 hover:bg-slate-700 border border-slate-700 p-2 rounded-xl transition"
                      >
                        <ListChecks size={16} className="text-blue-300" />
                      </button>

                      {canEdit && c.active && (
                        <button
                          onClick={() => setModal({ open: true, control: c })}
                          title={t("common.edit")}
                          className="bg-slate-800 hover:bg-slate-700 border border-slate-700 p-2 rounded-xl transition"
                        >
                          <Pencil size={16} className="text-amber-300" />
                        </button>
                      )}

                      {!canEdit ? null : c.active ? (
                        <button
                          onClick={() => archive(c)}
                          title={t("controls.archive")}
                          className="bg-slate-800 hover:bg-slate-700 border border-slate-700 p-2 rounded-xl transition"
                        >
                          <Archive size={16} className="text-red-300" />
                        </button>
                      ) : (
                        <button
                          onClick={() => restore(c)}
                          title={t("controls.restore")}
                          className="bg-slate-800 hover:bg-slate-700 border border-slate-700 p-2 rounded-xl transition"
                        >
                          <ArchiveRestore size={16} className="text-emerald-300" />
                        </button>
                      )}

                    </div>
                  </td>

                </tr>
              ))}

            </tbody>

          </table>

        </div>

        {loading && (
          <div className="text-center text-slate-500 py-12">{t("common.loading")}</div>
        )}

        {!loading && visible.length === 0 && (
          <div className="text-center text-slate-400 py-12">
            {search.trim()
              ? t("controls.noMatch")
              : t("controls.empty")}
          </div>
        )}

      </div>

    </>
  );
}
