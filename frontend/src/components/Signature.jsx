import { t } from "../i18n";

// Author mark shown under the login form and at the bottom of the menu.
export default function Signature({ placement = "above" }) {
  const tooltipPosition =
    placement === "below"
      ? "top-full left-1/2 -translate-x-1/2 mt-2"
      : "bottom-full left-0 mb-2";

  return (
    <span className="relative group">
      <span className="w-7 h-7 inline-flex items-center justify-center border border-slate-700 rounded text-xs text-slate-400 tracking-wider cursor-default select-none group-hover:border-slate-500 group-hover:text-white transition">
        CY
      </span>
      <span
        className={`absolute ${tooltipPosition} whitespace-nowrap bg-slate-800 border border-slate-700 text-xs text-slate-200 px-2.5 py-1.5 rounded opacity-0 group-hover:opacity-100 transition pointer-events-none`}
      >
        {t("app.credit")}
      </span>
    </span>
  );
}
