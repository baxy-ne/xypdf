import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import type { Rect } from "./pageData";

/** A page's glyphs as `page_text` sends them (see src-tauri/src/engine.rs). */
export type PageGlyphs = { text: string[]; boxes: number[]; line: number[]; space: boolean[] };

const cache = new Map<string, Promise<PageGlyphs>>();

/** The glyphs of a page, cached per document revision. */
export function pageGlyphs(doc: number, revision: number, page: number): Promise<PageGlyphs> {
  const key = `${doc}:${revision}:${page}`;
  let hit = cache.get(key);
  if (!hit) {
    hit = invoke<PageGlyphs>("page_text", { doc, page }).catch((e) => {
      cache.delete(key);
      throw e;
    });
    cache.set(key, hit);
    if (cache.size > 400) {
      const first = cache.keys().next().value;
      if (first !== undefined) cache.delete(first);
    }
  }
  return hit;
}

const box = (g: PageGlyphs, i: number): Rect => [g.boxes[4 * i] ?? 0, g.boxes[4 * i + 1] ?? 0, g.boxes[4 * i + 2] ?? 0, g.boxes[4 * i + 3] ?? 0];

/** The glyph at (x, y) in points, or the nearest one on the nearest line. */
export function glyphAt(g: PageGlyphs, x: number, y: number): number | null {
  const n = g.text.length;
  if (!n) return null;
  let bestLine = -1;
  let bestLineDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < n; i++) {
    const [x0, y0, x1, y1] = box(g, i);
    if (x >= x0 && x <= x1 && y >= y0 && y <= y1) return i;
    const d = y < y0 ? y0 - y : y > y1 ? y - y1 : 0;
    if (d < bestLineDist) {
      bestLineDist = d;
      bestLine = g.line[i] ?? -1;
    }
  }
  let best = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < n; i++) {
    if (g.line[i] !== bestLine) continue;
    const [x0, , x1] = box(g, i);
    const d = x < x0 ? x0 - x : x > x1 ? x - x1 : 0;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

/** Glyphs a..b (inclusive, either order) as text, with spaces and line breaks as the engine makes them. */
export function textOf(g: PageGlyphs, a: number, b: number): string {
  const [from, to] = a <= b ? [a, b] : [b, a];
  let s = "";
  for (let i = from; i <= to; i++) {
    if (i > from) {
      if (g.line[i] !== g.line[i - 1]) s += "\n";
      else if (g.space[i]) s += " ";
    }
    s += g.text[i] ?? "";
  }
  return s;
}

/** One rectangle per line over glyphs a..b: what the selection highlights and markup quads cover. */
export function lineRects(g: PageGlyphs, a: number, b: number): Rect[] {
  const [from, to] = a <= b ? [a, b] : [b, a];
  const lines = new Map<number, Rect>();
  for (let i = from; i <= to; i++) {
    const l = g.line[i] ?? 0;
    const [x0, y0, x1, y1] = box(g, i);
    const r = lines.get(l);
    lines.set(l, r ? [Math.min(r[0], x0), Math.min(r[1], y0), Math.max(r[2], x1), Math.max(r[3], y1)] : [x0, y0, x1, y1]);
  }
  return [...lines.values()];
}

/** Markup quads (top-left, top-right, bottom-left, bottom-right) for rectangles. */
export function quadsOf(rects: Rect[]): number[][] {
  return rects.map(([x0, y0, x1, y1]) => [x0, y0, x1, y0, x0, y1, x1, y1]);
}

/** The current text selection: one page of one document. */
export type Selection = { doc: number; page: number; anchor: number; focus: number; glyphs: PageGlyphs };

export const useSelection = create<{ selection: Selection | null }>()(() => ({ selection: null }));

export function selectedText(): string {
  const s = useSelection.getState().selection;
  return s ? textOf(s.glyphs, s.anchor, s.focus) : "";
}

export function clearSelection() {
  useSelection.setState({ selection: null });
}
