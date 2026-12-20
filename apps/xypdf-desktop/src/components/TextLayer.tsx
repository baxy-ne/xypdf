import { Copy, Highlighter, Strikethrough, Underline } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { authorArgs } from "@/lib/author";
import { t } from "@/lib/i18n";
import { useDocs } from "@/lib/store";
import { clearSelection, glyphAt, lineRects, type PageGlyphs, pageGlyphs, quadsOf, selectedText, useSelection } from "@/lib/text";
import { openContextMenu } from "./ContextMenu";

export type Markup = "highlight" | "underline" | "strikeout";

const COLORS: Record<Markup, string> = { highlight: "#FFE14D", underline: "#1F6FEB", strikeout: "#D1242F" };

export async function copySelection() {
  const text = selectedText();
  if (text) await navigator.clipboard.writeText(text);
}

/**
 * Selectable text over one page: drag to select, Ctrl+C or the context menu to copy, and
 * markup (highlight, underline, strike out) on the selection. With `markup` set, releasing
 * the mouse marks the selection at once, as a highlighter does.
 */
export function TextLayer({
  doc,
  revision,
  page,
  zoom,
  near,
  markup,
  color,
  onMarked,
}: {
  doc: number;
  revision: number;
  page: number;
  zoom: number;
  near: boolean;
  markup?: Markup | null;
  color?: string;
  /** Instead of markup: what to do with the selected lines (one rectangle each), as releasing the mouse ends a selection. */
  onMarked?: (rects: [number, number, number, number][]) => void;
}) {
  const edit = useDocs((s) => s.edit);
  const [glyphs, setGlyphs] = useState<PageGlyphs | null>(null);
  const selection = useSelection((s) => (s.selection?.doc === doc && s.selection.page === page ? s.selection : null));
  const dragging = useRef(false);

  useEffect(() => {
    if (!near) return;
    let alive = true;
    pageGlyphs(doc, revision, page)
      .then((g) => alive && setGlyphs(g))
      .catch(() => alive && setGlyphs(null));
    return () => {
      alive = false;
    };
  }, [doc, revision, page, near]);

  const pointAt = (e: { clientX: number; clientY: number; currentTarget: Element }) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [(e.clientX - r.left) / zoom, (e.clientY - r.top) / zoom] as const;
  };

  const mark = (type: Markup) => {
    const s = useSelection.getState().selection;
    if (!s || s.doc !== doc || s.page !== page) return;
    const quads = quadsOf(lineRects(s.glyphs, s.anchor, s.focus));
    clearSelection();
    if (quads.length) void edit(doc, "comment_add", { page, type, quads, color: color ?? COLORS[type], ...authorArgs() });
  };

  const rects = selection ? lineRects(selection.glyphs, selection.anchor, selection.focus) : [];
  return (
    <div
      className="absolute inset-0"
      style={{ cursor: glyphs?.text.length ? "text" : "default" }}
      onPointerDown={(e) => {
        if (e.button !== 0 || !glyphs) return;
        const [x, y] = pointAt(e);
        const i = glyphAt(glyphs, x, y);
        if (i === null) {
          clearSelection();
          return;
        }
        e.currentTarget.setPointerCapture(e.pointerId);
        dragging.current = true;
        useSelection.setState({ selection: { doc, page, anchor: i, focus: i, glyphs } });
      }}
      onPointerMove={(e) => {
        if (!dragging.current || !glyphs) return;
        const [x, y] = pointAt(e);
        const i = glyphAt(glyphs, x, y);
        const s = useSelection.getState().selection;
        if (i !== null && s && s.focus !== i) useSelection.setState({ selection: { ...s, focus: i } });
      }}
      onPointerUp={() => {
        if (!dragging.current) return;
        dragging.current = false;
        const s = useSelection.getState().selection;
        // A click without dragging selects nothing.
        if (s && s.anchor === s.focus) clearSelection();
        else if (onMarked && s) {
          const rects = lineRects(s.glyphs, s.anchor, s.focus);
          clearSelection();
          onMarked(rects);
        } else if (markup) mark(markup);
      }}
      onContextMenu={(e) => {
        if (!selection) return;
        openContextMenu(e, [
          { label: t("Kopieren"), icon: Copy, onSelect: () => void copySelection() },
          "separator",
          { label: t("Hervorheben"), icon: Highlighter, onSelect: () => mark("highlight") },
          { label: t("Unterstreichen"), icon: Underline, onSelect: () => mark("underline") },
          { label: t("Durchstreichen"), icon: Strikethrough, onSelect: () => mark("strikeout") },
        ]);
      }}
    >
      {rects.map((r, i) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: one rectangle per selected line, in order
          key={i}
          className="pointer-events-none absolute bg-[rgb(11_95_204_/_0.28)]"
          style={{ left: r[0] * zoom, top: r[1] * zoom, width: (r[2] - r[0]) * zoom, height: (r[3] - r[1]) * zoom }}
        />
      ))}
    </div>
  );
}
