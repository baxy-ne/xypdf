import { save as saveDialog } from "@tauri-apps/plugin-dialog";
import { create } from "zustand";
import { ask, askText } from "./dialogs";
import { closeDocument, type DocInfo, type DocSummary, errorText, openDocument, type PageInfo, tool } from "./engine";
import { t } from "./i18n";

export type Mode = "read" | "organize" | "fill" | "edit" | "comment" | "redact" | "form";

/** Tools of the Fill & Sign and Edit modes. */
export type Tool =
  | "select"
  | "fill-text"
  | "fill-check"
  | "fill-cross"
  | "fill-dot"
  | "fill-line"
  | "fill-date"
  | "fill-signature"
  | "fill-initials"
  | "edit-text"
  | "add-text"
  | "comment-highlight"
  | "comment-underline"
  | "comment-strikeout"
  | "comment-note"
  | "comment-textbox"
  | "comment-rect"
  | "comment-oval"
  | "comment-line"
  | "comment-arrow"
  | "comment-ink"
  | "comment-stamp"
  | "redact-text"
  | "redact-area"
  | "add-link"
  | "form-text"
  | "form-date"
  | "form-checkbox"
  | "form-radio"
  | "form-combo"
  | "form-list"
  | "form-button"
  | "form-signature";

export type OpenDoc = {
  id: number;
  name: string;
  path: string | null;
  pages: PageInfo[];
  dirty: boolean;
  canUndo: boolean;
  canRedo: boolean;
  /** Bumped after every change to the document, so its pictures are drawn again. */
  revision: number;
  mode: Mode;
  tool: Tool;
  /** Selected pages (1-based) in Organize. */
  selection: number[];
  /** 1 = 100 %. */
  zoom: number;
  /** Fit the page width to the window; manual zoom turns it off. */
  fitWidth: boolean;
  /** Fit the whole page into the window (instead of its width). */
  fitPage: boolean;
  /** One column of pages, or two side by side. */
  spread: boolean;
  /** The 1-based page most in view. */
  page: number;
  /** A page the view should scroll to, set by navigation and cleared once done. */
  scrollTo: number | null;
};

type State = {
  docs: OpenDoc[];
  activeId: number | null;
  error: string | null;
  /** A short confirmation shown for a few seconds. */
  notice: string | null;
  busy: number;
  recent: string[];
  open: (paths: string[]) => Promise<void>;
  close: (id: number) => Promise<boolean>;
  activate: (id: number | null) => void;
  update: (id: number, change: Partial<OpenDoc>) => void;
  /** Runs an engine tool on a document, then reads the document back. Returns the tool's result, or null on failure. */
  edit: <T = Record<string, unknown>>(id: number, name: string, args?: Record<string, unknown>) => Promise<T | null>;
  save: (id: number, saveAs?: boolean) => Promise<boolean>;
  /** Runs `job` with the busy indicator; a failure shows in the error banner. */
  task: <T>(job: () => Promise<T>) => Promise<T | null>;
  fail: (message: string) => void;
  inform: (message: string) => void;
  dismissError: () => void;
  /** Browser-style history: tab, mode and page jumps. Returns whether it went anywhere. */
  goBack: () => boolean;
  goForward: () => boolean;
};

/** A place to come back to: which tab (null: the start screen), its mode and page. */
type Place = { docId: number | null; mode: Mode; page: number };

const HISTORY_MAX = 100;

const RECENT_KEY = "xypdf.recent";
const RECENT_MAX = 12;
const PDF_FILTER = [{ name: t("PDF-Dokument"), extensions: ["pdf"] }];

function loadRecent(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((p) => typeof p === "string").slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

function remember(recent: string[], path: string): string[] {
  const next = [path, ...recent.filter((p) => p.toLowerCase() !== path.toLowerCase())].slice(0, RECENT_MAX);
  localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  return next;
}

function fromInfo(info: DocInfo): OpenDoc {
  return {
    ...summaryFields(info.document),
    pages: info.pages,
    revision: 0,
    mode: "read",
    tool: "select",
    selection: [],
    zoom: 1,
    fitWidth: true,
    fitPage: false,
    spread: false,
    page: 1,
    scrollTo: null,
  };
}

/** `\\?\C:\…` (the engine's verbatim form) → `C:\…`. */
export function displayPath(path: string): string {
  return path.replace(/^\\\\\?\\UNC\\/, "\\\\").replace(/^\\\\\?\\/, "");
}

function summaryFields(d: DocSummary) {
  return { id: d.doc, name: d.name, path: d.path ? displayPath(d.path) : null, dirty: d.dirty, canUndo: d.undo, canRedo: d.redo };
}

/** Opens a file, asking for its password when it has one (again after a wrong one). */
async function openWithPassword(path: string): Promise<DocInfo> {
  let password: string | undefined;
  let error: string | undefined;
  for (;;) {
    try {
      return await openDocument(path, password);
    } catch (e) {
      // The engine's own (English) message, before translation.
      if (!/protected by a password|password is incorrect/i.test(String(e))) throw e;
      if (password !== undefined) error = t("Das Passwort ist falsch. Bitte noch einmal versuchen.");
      const answer = await askText({
        title: t("Passwort erforderlich"),
        message: t("„{name}“ ist mit einem Passwort geschützt.", { name: fileName(path) }),
        ok: t("Öffnen"),
        password: true,
        placeholder: t("Passwort"),
        error,
      });
      if (answer === null) throw new Error(t("Öffnen abgebrochen"));
      password = answer;
    }
  }
}

export function fileName(path: string) {
  return path.split(/[\\/]/).pop() ?? path;
}

export const useDocs = create<State>()((set, get) => {
  const back: Place[] = [];
  const forward: Place[] = [];
  let replaying = false;

  const here = (): Place => {
    const s = get();
    const d = s.docs.find((x) => x.id === s.activeId);
    return { docId: s.activeId, mode: d?.mode ?? "read", page: d?.page ?? 1 };
  };
  const same = (a: Place, b: Place) => a.docId === b.docId && a.mode === b.mode && a.page === b.page;
  /** Records where we are, before navigating away. */
  const leave = () => {
    if (replaying) return;
    const place = here();
    const last = back.at(-1);
    if (!last || !same(last, place)) back.push(place);
    if (back.length > HISTORY_MAX) back.shift();
    forward.length = 0;
  };
  const exists = (p: Place) => p.docId === null || get().docs.some((d) => d.id === p.docId);
  const go = (from: Place[], to: Place[]) => {
    let target = from.pop();
    while (target && (!exists(target) || same(target, here()))) target = from.pop();
    if (!target) return false;
    to.push(here());
    const place = target;
    replaying = true;
    set((s) => ({
      activeId: place.docId,
      docs: s.docs.map((d) => (d.id === place.docId ? { ...d, mode: place.mode, scrollTo: place.page !== d.page ? place.page : null } : d)),
    }));
    replaying = false;
    return true;
  };

  /** Reads a document back after a change: pages, flags, a new revision; keeps page and selection in range. */
  async function refresh(id: number) {
    const info = await tool<DocInfo>("doc_info", { doc: id });
    set((s) => ({
      docs: s.docs.map((d) => {
        if (d.id !== id) return d;
        const n = info.pages.length;
        return {
          ...d,
          ...summaryFields(info.document),
          pages: info.pages,
          revision: d.revision + 1,
          page: Math.min(Math.max(1, d.page), Math.max(1, n)),
          selection: d.selection.filter((p) => p <= n),
        };
      }),
    }));
  }

  const task: State["task"] = async (job) => {
    set((s) => ({ busy: s.busy + 1 }));
    try {
      return await job();
    } catch (e) {
      set({ error: errorText(e) });
      return null;
    } finally {
      set((s) => ({ busy: s.busy - 1 }));
    }
  };

  return {
    docs: [],
    activeId: null,
    error: null,
    notice: null,
    busy: 0,
    recent: loadRecent(),

    async open(paths) {
      for (const path of paths) {
        const already = get().docs.find((d) => d.path && d.path.toLowerCase() === path.toLowerCase());
        if (already) {
          if (already.id !== get().activeId) leave();
          set({ activeId: already.id });
          continue;
        }
        await task(async () => {
          try {
            const doc = fromInfo(await openWithPassword(path));
            leave();
            set((s) => ({ docs: [...s.docs, doc], activeId: doc.id, recent: remember(s.recent, path) }));
          } catch (e) {
            if (errorText(e) === t("Öffnen abgebrochen")) return;
            throw new Error(t("„{name}“ konnte nicht geöffnet werden: {error}", { name: fileName(path), error: errorText(e) }));
          }
        });
      }
    },

    async close(id) {
      const doc = get().docs.find((d) => d.id === id);
      if (!doc) return true;
      if (doc.dirty) {
        const choice = await ask({
          title: t("Änderungen speichern?"),
          message: t("„{name}“ wurde geändert. Sollen die Änderungen gespeichert werden?", { name: doc.name }),
          buttons: [
            { id: "save", label: t("Speichern"), primary: true },
            { id: "discard", label: t("Nicht speichern") },
            { id: "cancel", label: t("Abbrechen") },
          ],
        });
        if (choice === "cancel" || choice === null) return false;
        if (choice === "save" && !(await get().save(id))) return false;
      }
      await task(() => closeDocument(id, true));
      set((s) => {
        const index = s.docs.findIndex((d) => d.id === id);
        const docs = s.docs.filter((d) => d.id !== id);
        const neighbour = docs[Math.min(index, docs.length - 1)];
        return { docs, activeId: s.activeId === id ? (neighbour?.id ?? null) : s.activeId };
      });
      return true;
    },

    activate(id) {
      if (id !== get().activeId) leave();
      set({ activeId: id });
    },

    update(id, change) {
      const doc = get().docs.find((d) => d.id === id);
      if (doc && ((change.mode && change.mode !== doc.mode) || (change.scrollTo != null && change.scrollTo !== doc.page))) leave();
      set((s) => ({ docs: s.docs.map((d) => (d.id === id ? { ...d, ...change } : d)) }));
    },

    async edit(id, name, args = {}) {
      return task(async () => {
        try {
          return await tool(name, { doc: id, ...args });
        } finally {
          await refresh(id);
        }
      });
    },

    async save(id, saveAs = false) {
      const doc = get().docs.find((d) => d.id === id);
      if (!doc) return false;
      let path: string | undefined;
      if (saveAs || !doc.path) {
        const picked = await saveDialog({ defaultPath: doc.path ?? doc.name, filters: PDF_FILTER });
        if (!picked) return false;
        path = picked.toLowerCase().endsWith(".pdf") ? picked : `${picked}.pdf`;
      }
      const result = await task(async () => {
        await tool("doc_save", path ? { doc: id, path } : { doc: id });
        await refresh(id);
        return true;
      });
      if (result && path) set((s) => ({ recent: remember(s.recent, path) }));
      return result ?? false;
    },

    task,

    fail(message) {
      set({ error: message });
    },

    inform(message) {
      set({ notice: message });
      window.setTimeout(() => {
        if (get().notice === message) set({ notice: null });
      }, 5000);
    },

    dismissError() {
      set({ error: null });
    },

    goBack: () => go(back, forward),
    goForward: () => go(forward, back),
  };
});

export function useActiveDoc(): OpenDoc | undefined {
  return useDocs((s) => s.docs.find((d) => d.id === s.activeId));
}

export const ZOOM_STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5, 6, 8];
export const ZOOM_MIN = ZOOM_STEPS[0] ?? 0.25;
export const ZOOM_MAX = ZOOM_STEPS[ZOOM_STEPS.length - 1] ?? 8;

export function nextZoom(zoom: number, direction: 1 | -1): number {
  const steps = direction > 0 ? ZOOM_STEPS : [...ZOOM_STEPS].reverse();
  return steps.find((z) => (direction > 0 ? z > zoom + 0.001 : z < zoom - 0.001)) ?? zoom;
}

/** "1-3, 7" for a sorted page list. */
export function pageRanges(pages: number[]): string {
  const out: string[] = [];
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  for (let i = 0; i < sorted.length; ) {
    const start = sorted[i] ?? 0;
    let end = start;
    while (sorted[i + 1] === end + 1) {
      end++;
      i++;
    }
    out.push(start === end ? String(start) : `${start}–${end}`);
    i++;
  }
  return out.join(", ");
}
