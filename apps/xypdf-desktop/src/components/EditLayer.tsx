import { Check, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { t } from "@/lib/i18n";
import { type AddedItem, type PageObject, type Paragraph, type Rect, useToolData } from "@/lib/pageData";
import { type Tool, useDocs } from "@/lib/store";
import { openContextMenu } from "./ContextMenu";
import { cn } from "./ui";

export type TextStyle = { size: number; font: "helvetica" | "times" | "courier"; color: string; bold: boolean; italic: boolean };

type Editing = { kind: "paragraph"; paragraph: Paragraph } | { kind: "added"; item: AddedItem } | { kind: "new"; at: [number, number] };
type Drag = { obj: PageObject; x: number; y: number; dx: number; dy: number; started: boolean };

/**
 * Editing on one page: existing paragraphs and added text open in place to change, objects
 * (paragraphs, images, added content) move by dragging, and Add Text places new text.
 */
export function EditLayer({ doc, revision, page, zoom, tool, style, near }: { doc: number; revision: number; page: number; zoom: number; tool: Tool; style: TextStyle; near: boolean }) {
  const { edit, fail } = useDocs();
  const objects = useToolData<{ objects: PageObject[]; generation: number }>(doc, revision, "object_list", { page }, near);
  const paragraphs = useToolData<{ paragraphs: Paragraph[] }>(doc, revision, "text_paragraphs", { page }, near);
  const added = useToolData<{ items: AddedItem[] }>(doc, revision, "content_list", {}, near);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  dragRef.current = drag;

  const addedHere = (added?.items ?? []).filter((a) => a.page === page);
  const paragraphOf = (index: number) => paragraphs?.paragraphs.find((p) => p.paragraph === index);
  const addedOf = (index: number) => addedHere.find((a) => a.index === index);
  const keyOf = (o: PageObject) => `${o.kind}:${o.index}`;

  // Dragging an object moves it by the distance dragged.
  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = (e.clientX - d.x) / zoom;
      const dy = (e.clientY - d.y) / zoom;
      setDrag({ ...d, dx, dy, started: d.started || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4 });
    };
    const up = () => {
      const d = dragRef.current;
      setDrag(null);
      if (!d) return;
      if (!d.started) {
        open(d.obj);
        return;
      }
      void edit(doc, "object_move", { page, objects: [{ kind: d.obj.kind, index: d.obj.index }], offset: [round(d.dx), round(d.dy)], generation: objects?.generation });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up, { once: true });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [drag !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  // Delete removes selected added content.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!selected || editing || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "Delete" || e.key === "Backspace") {
        const [kind, index] = selected.split(":");
        if (kind === "added") {
          e.preventDefault();
          void edit(doc, "content_delete", { page, index: Number(index) });
          setSelected(null);
        }
      } else if (e.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function open(obj: PageObject) {
    setSelected(keyOf(obj));
    if (obj.kind === "text") {
      const p = paragraphOf(obj.index);
      if (p?.clipping) fail(t("Dieser Text ist als Beschneidungspfad gezeichnet und kann nicht als Text bearbeitet werden."));
      else if (p) setEditing({ kind: "paragraph", paragraph: p });
    } else if (obj.kind === "added") {
      const item = addedOf(obj.index);
      if (item && typeof item.text === "string") setEditing({ kind: "added", item });
    }
  }

  const onBackgroundClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    setSelected(null);
    if (tool !== "add-text" || editing) return;
    const r = e.currentTarget.getBoundingClientRect();
    setEditing({ kind: "new", at: [(e.clientX - r.left) / zoom, (e.clientY - r.top) / zoom - style.size * 0.4] });
  };

  const commit = async (text: string) => {
    const current = editing;
    setEditing(null);
    if (!current) return;
    if (current.kind === "paragraph") {
      if (text !== current.paragraph.editor_text) await edit(doc, "text_edit", { page, paragraph: current.paragraph.paragraph, text });
    } else if (current.kind === "added") {
      if (text !== current.item.text) await edit(doc, "content_update", { page, index: current.item.index, text });
    } else if (text.trim()) {
      await edit(doc, "page_add_text", {
        page,
        at: current.at.map(round),
        width: Math.max(60, Math.min(400, (text.split("\n").reduce((m, l) => Math.max(m, l.length), 0) + 2) * style.size * 0.55)),
        text,
        size: style.size,
        font: style.font,
        color: style.color,
        bold: style.bold,
        italic: style.italic,
      });
    }
  };

  const shown = (objects?.objects ?? []).filter((o) => !(editing?.kind === "paragraph" && o.kind === "text" && o.index === editing.paragraph.paragraph));
  return (
    <div className={cn("absolute inset-0 z-10", tool === "add-text" && "cursor-text")} onClick={onBackgroundClick}>
      {shown.map((o) => {
        const k = keyOf(o);
        const moving = drag?.started && keyOf(drag.obj) === k;
        const offset = moving ? { x: drag.dx * zoom, y: drag.dy * zoom } : { x: 0, y: 0 };
        return (
          <div
            key={k}
            title={o.kind === "image" ? t("Bild: ziehen zum Verschieben") : t("Klicken zum Bearbeiten, ziehen zum Verschieben")}
            className={cn(
              "edit-object absolute",
              selected === k && "edit-selected",
              moving && "edit-moving",
              o.kind === "image" ? "cursor-move" : "cursor-text",
            )}
            style={box(o.rect, zoom, offset)}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              setSelected(k);
              setDrag({ obj: o, x: e.clientX, y: e.clientY, dx: 0, dy: 0, started: false });
            }}
            onClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => {
              setSelected(k);
              openContextMenu(e, [
                ...(o.kind !== "image" ? [{ label: t("Text bearbeiten"), onSelect: () => open(o) }] : []),
                ...(o.kind === "added" ? [{ label: t("Löschen"), danger: true, onSelect: () => void edit(doc, "content_delete", { page, index: o.index }) }] : []),
              ]);
            }}
          />
        );
      })}
      {editing && <InlineEditor editing={editing} zoom={zoom} style={style} onCommit={(text) => void commit(text)} onCancel={() => setEditing(null)} />}
    </div>
  );
}

const round = (v: number) => Math.round(v * 100) / 100;

function box(rect: Rect, zoom: number, offset = { x: 0, y: 0 }): React.CSSProperties {
  const pad = 2;
  return {
    left: rect[0] * zoom - pad + offset.x,
    top: rect[1] * zoom - pad + offset.y,
    width: (rect[2] - rect[0]) * zoom + 2 * pad,
    height: (rect[3] - rect[1]) * zoom + 2 * pad,
  };
}

/** A text area over the text being edited, sized and styled like it. Ctrl+Enter applies, Escape cancels. */
function InlineEditor({ editing, zoom, style, onCommit, onCancel }: { editing: Editing; zoom: number; style: TextStyle; onCommit: (text: string) => void; onCancel: () => void }) {
  const initial = editing.kind === "paragraph" ? editing.paragraph.editor_text : editing.kind === "added" ? (editing.item.text ?? "") : "";
  const [text, setText] = useState(initial);
  const size = editing.kind === "paragraph" ? editing.paragraph.size : editing.kind === "added" ? (editing.item.size ?? style.size) : style.size;
  const rect: Rect =
    editing.kind === "paragraph"
      ? editing.paragraph.rect
      : editing.kind === "added"
        ? editing.item.rect
        : [editing.at[0], editing.at[1], editing.at[0] + 220, editing.at[1] + size * 1.4];
  const lines = Math.max(1, text.split("\n").length);
  const font = editing.kind === "paragraph" ? editing.paragraph.font.toLowerCase() : style.font;
  const family = font.includes("times") || font.includes("serif") ? "'Times New Roman', serif" : font.includes("courier") || font.includes("mono") ? "'Courier New', monospace" : "Helvetica, Arial, sans-serif";

  return (
    <div className="absolute z-20" style={{ left: rect[0] * zoom - 3, top: rect[1] * zoom - 3 }} onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
      <textarea
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onCancel();
          if (e.key === "Enter" && (e.ctrlKey || (editing.kind === "new" && !e.shiftKey))) {
            e.preventDefault();
            onCommit(text);
          }
        }}
        className="block resize rounded-sm border-2 border-brand bg-white p-0.5 text-black shadow-lg outline-none"
        style={{
          fontSize: size * zoom,
          lineHeight: 1.2,
          fontFamily: family,
          width: Math.max(140, (rect[2] - rect[0]) * zoom + 12),
          height: Math.max(size * zoom * 1.5, lines * size * zoom * 1.2 + 10, (rect[3] - rect[1]) * zoom + 8),
        }}
      />
      <div className="mt-1 flex gap-1">
        <button type="button" title={t("Übernehmen (Strg+Enter)")} className="flex h-7 items-center gap-1 rounded bg-brand px-2 text-xs text-white" onClick={() => onCommit(text)}>
          <Check size={14} /> {t("Übernehmen")}
        </button>
        <button type="button" title={t("Abbrechen (Esc)")} className="flex h-7 items-center gap-1 rounded border border-line bg-surface px-2 text-xs" onClick={onCancel}>
          <X size={14} /> {t("Abbrechen")}
        </button>
      </div>
    </div>
  );
}
