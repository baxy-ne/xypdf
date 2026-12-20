import { create } from "zustand";
import { closeDocument, type DocInfo, errorText, openDocument, type PageInfo } from "./engine";

export type OpenDoc = {
  id: number;
  name: string;
  path: string | null;
  pages: PageInfo[];
  /** 1 = 100 %. */
  zoom: number;
  /** Fit the page width to the window; manual zoom turns it off. */
  fitWidth: boolean;
  /** The 1-based page most in view. */
  page: number;
  /** A page the view should scroll to, set by navigation and cleared once done. */
  scrollTo: number | null;
};

type State = {
  docs: OpenDoc[];
  activeId: number | null;
  error: string | null;
  opening: number;
  recent: string[];
  open: (paths: string[]) => Promise<void>;
  close: (id: number) => Promise<void>;
  activate: (id: number | null) => void;
  update: (id: number, change: Partial<OpenDoc>) => void;
  dismissError: () => void;
};

const RECENT_KEY = "xypdf.recent";
const RECENT_MAX = 12;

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
    id: info.document.doc,
    name: info.document.name,
    path: info.document.path,
    pages: info.pages,
    zoom: 1,
    fitWidth: true,
    page: 1,
    scrollTo: null,
  };
}

export const useDocs = create<State>()((set, get) => ({
  docs: [],
  activeId: null,
  error: null,
  opening: 0,
  recent: loadRecent(),

  async open(paths) {
    for (const path of paths) {
      const already = get().docs.find((d) => d.path && d.path.toLowerCase() === path.toLowerCase());
      if (already) {
        set({ activeId: already.id });
        continue;
      }
      set((s) => ({ opening: s.opening + 1 }));
      try {
        const doc = fromInfo(await openDocument(path));
        set((s) => ({ docs: [...s.docs, doc], activeId: doc.id, recent: remember(s.recent, path) }));
      } catch (e) {
        set({ error: `„${path}" konnte nicht geöffnet werden: ${errorText(e)}` });
      } finally {
        set((s) => ({ opening: s.opening - 1 }));
      }
    }
  },

  async close(id) {
    try {
      await closeDocument(id, true);
    } catch (e) {
      set({ error: errorText(e) });
    }
    set((s) => {
      const index = s.docs.findIndex((d) => d.id === id);
      const docs = s.docs.filter((d) => d.id !== id);
      const neighbour = docs[Math.min(index, docs.length - 1)];
      return { docs, activeId: s.activeId === id ? (neighbour?.id ?? null) : s.activeId };
    });
  },

  activate(id) {
    set({ activeId: id });
  },

  update(id, change) {
    set((s) => ({ docs: s.docs.map((d) => (d.id === id ? { ...d, ...change } : d)) }));
  },

  dismissError() {
    set({ error: null });
  },
}));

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
