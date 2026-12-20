import { create } from "zustand";
import { errorText, tool } from "./engine";
import type { Rect } from "./pageData";

export type Hit = { page: number; rects: Rect[] };

type SearchState = {
  open: boolean;
  doc: number | null;
  query: string;
  hits: Hit[];
  current: number;
  searching: boolean;
  more: boolean;
  error: string | null;
};

export const useSearch = create<SearchState>()(() => ({
  open: false,
  doc: null,
  query: "",
  hits: [],
  current: 0,
  searching: false,
  more: false,
  error: null,
}));

const LIMIT = 1000;
let generation = 0;

export async function runSearch(doc: number, query: string) {
  const mine = ++generation;
  if (!query.trim()) {
    useSearch.setState({ doc, query, hits: [], current: 0, searching: false, more: false, error: null });
    return;
  }
  useSearch.setState({ doc, query, searching: true, error: null });
  try {
    const r = await tool<{ matches: Hit[]; complete: boolean }>("text_find", { doc, query, limit: LIMIT });
    if (mine !== generation) return;
    useSearch.setState({ hits: r.matches ?? [], current: 0, searching: false, more: !r.complete });
  } catch (e) {
    if (mine === generation) useSearch.setState({ hits: [], searching: false, error: errorText(e) });
  }
}

export function openSearch(doc: number) {
  useSearch.setState({ open: true, doc });
}

export function closeSearch() {
  generation++;
  useSearch.setState({ open: false, hits: [], current: 0, searching: false });
}

export function stepHit(direction: 1 | -1) {
  const { hits, current } = useSearch.getState();
  if (!hits.length) return;
  useSearch.setState({ current: (current + direction + hits.length) % hits.length });
}
