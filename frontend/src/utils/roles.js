import { t } from "../i18n";

const RANK = { viewer: 1, operator: 2, editor: 3, admin: 4 };

export const ROLE_CODES = ["admin", "editor", "operator", "viewer"];

export const roleLabel = (code) => t(`roles.${code}.label`);

export const roleDescription = (code) => t(`roles.${code}.description`);

export const ROLE_STYLES = {
  admin: "bg-blue-500/15 text-blue-300 border-blue-500/30",
  editor: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  operator: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  viewer: "bg-slate-500/15 text-slate-300 border-slate-500/30",
};

export function hasRole(me, minRole) {
  return Boolean(me) && (RANK[me.role] || 0) >= RANK[minRole];
}
