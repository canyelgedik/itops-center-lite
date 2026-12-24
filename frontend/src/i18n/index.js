import en from "./en";
import tr from "./tr";

// To add a language: create xx.js with the same keys as en.js, add it here,
// and add its code to SUPPORTED_LANGUAGES in backend/config.py.
const DICTIONARIES = { en, tr };

export const LANGUAGES = [
  { code: "en", label: "English", locale: "en-GB" },
  { code: "tr", label: "Türkçe", locale: "tr-TR" },
];

const STORAGE_KEY = "lang";

let current = "en";

function storedLanguage() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return DICTIONARIES[value] ? value : null;
  } catch {
    return null;
  }
}

function browserLanguage() {
  const code = (navigator.language || "").slice(0, 2).toLowerCase();
  return DICTIONARIES[code] ? code : null;
}

/** Language chosen by this user on this browser, if any. */
export function hasStoredLanguage() {
  return storedLanguage() !== null;
}

/** Picks the language to start with: the user's own choice, else the organisation default, else the browser. */
export function resolveLanguage(orgDefault) {
  return storedLanguage() || (DICTIONARIES[orgDefault] ? orgDefault : null) || browserLanguage() || "en";
}

export function setLanguage(code, { remember = false } = {}) {
  current = DICTIONARIES[code] ? code : "en";
  document.documentElement.lang = current;

  if (remember) {
    try {
      localStorage.setItem(STORAGE_KEY, current);
    } catch {
      // storage can be unavailable (private mode); the choice then lasts for this visit
    }
  }

  return current;
}

export function getLanguage() {
  return current;
}

export function locale() {
  return LANGUAGES.find((l) => l.code === current)?.locale || "en-GB";
}

function lookup(dictionary, key) {
  return key.split(".").reduce((node, part) => (node == null ? undefined : node[part]), dictionary);
}

/**
 * Translates a key such as "tasks.tabs.open".
 * {name} placeholders are filled from vars. A value that is an object with
 * one/other keys is chosen by vars.count.
 */
export function t(key, vars = {}) {
  let value = lookup(DICTIONARIES[current], key);
  if (value === undefined) value = lookup(DICTIONARIES.en, key);
  if (value === undefined) return key;

  if (typeof value === "object" && value !== null && "other" in value) {
    value = vars.count === 1 && "one" in value ? value.one : value.other;
  }

  if (typeof value !== "string") return key;

  return value.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match));
}

/** Case-insensitive text match that respects the current language (e.g. Turkish İ/ı). */
export function includesText(haystack, needle) {
  const loc = locale();
  return (haystack || "").toLocaleLowerCase(loc).includes(needle.toLocaleLowerCase(loc));
}

export function compareText(a, b) {
  return a.localeCompare(b, locale());
}
