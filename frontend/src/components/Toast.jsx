import { t } from "../i18n";
import {
  CheckCircle2,
  AlertTriangle,
  X,
} from "lucide-react";

export default function Toast({
  open,
  setOpen,
  message,
  type = "success",
}) {

  if (!open)
    return null;

  return (
    <div className="fixed top-6 right-6 z-[200] animate-in slide-in-from-right duration-300">

      <div className={`
        min-w-[350px]
        border
        rounded-3xl
        shadow-2xl
        p-5
        flex items-start gap-4
        backdrop-blur-xl
        ${
          type === "success"
            ? "bg-emerald-500/10 border-emerald-500/30"
            : "bg-red-500/10 border-red-500/30"
        }
      `}>

        <div className={`
          p-3 rounded-2xl
          ${
            type === "success"
              ? "bg-emerald-500"
              : "bg-red-500"
          }
        `}>

          {type === "success" ? (

            <CheckCircle2
              size={22}
              className="text-white"
            />

          ) : (

            <AlertTriangle
              size={22}
              className="text-white"
            />

          )}

        </div>

        <div className="flex-1">

          <h3 className="font-semibold text-white mb-1">

            {type === "success"
              ? t("toast.success")
              : t("toast.error")}

          </h3>

          <p className="text-slate-300 text-sm">
            {message}
          </p>

        </div>

        <button
          onClick={() =>
            setOpen(false)
          }
          className="text-slate-400 hover:text-white transition"
        >

          <X size={18} />

        </button>

      </div>

    </div>
  );
}
