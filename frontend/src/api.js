import axios from "axios";

import { t } from "./i18n";

const api = axios.create({
  baseURL: "/api",
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

/**
 * The backend answers errors with a code (e.g. "task_not_open") or
 * {code, ...values}. This turns them into a message in the current language.
 */
export function errorMessage(err, fallback) {
  const detail = err?.response?.data?.detail;

  if (typeof detail === "string" && detail) {
    const key = `errors.${detail}`;
    const text = t(key);
    return text === key ? fallback : text;
  }

  if (detail && typeof detail === "object" && !Array.isArray(detail) && detail.code) {
    const key = `errors.${detail.code}`;
    const text = t(key, detail);
    return text === key ? fallback : text;
  }

  return fallback;
}

export default api;
