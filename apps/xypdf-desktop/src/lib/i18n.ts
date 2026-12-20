import { EN } from "./i18n.en";

/** The languages the interface is translated into. German is the source text. */
export type Lang = "de" | "en";
export type LangSetting = "system" | Lang;

const LANG_KEY = "xypdf.lang";

function readSetting(): LangSetting {
  try {
    const v = localStorage.getItem(LANG_KEY);
    return v === "de" || v === "en" ? v : "system";
  } catch {
    return "system";
  }
}

let current: Lang | null = null;

/** The language in use: the stored choice, or German when Windows is German and English otherwise. */
export function lang(): Lang {
  if (!current) {
    const setting = readSetting();
    current = setting !== "system" ? setting : (navigator.language || "").toLowerCase().startsWith("de") ? "de" : "en";
  }
  return current;
}

/** The stored choice, including "system". */
export function langSetting(): LangSetting {
  return readSetting();
}

/** Stores the language choice and reloads, so every label picks it up. */
export function setLang(v: LangSetting) {
  try {
    if (v === "system") localStorage.removeItem(LANG_KEY);
    else localStorage.setItem(LANG_KEY, v);
  } catch {
    // Storage unavailable: nothing to remember.
  }
  window.location.reload();
}

/**
 * Translates a German interface text. The German text is the key: in German it is returned as is,
 * in English it is looked up in `EN` (falling back to German). `{name}` placeholders take `vars`.
 */
export function t(de: string, vars?: Record<string, string | number>): string {
  return fill(lang() === "de" ? de : (EN[de] ?? de), vars);
}

/**
 * Like `t`, for a German text that needs a different translation in one place: the English is
 * looked up as `"context::German"` first (e.g. `tc("zoom", "Verkleinern")` is "Zoom out", not "Compress").
 */
export function tc(context: string, de: string, vars?: Record<string, string | number>): string {
  return fill(lang() === "de" ? de : (EN[`${context}::${de}`] ?? EN[de] ?? de), vars);
}

function fill(text: string, vars?: Record<string, string | number>): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole));
}
