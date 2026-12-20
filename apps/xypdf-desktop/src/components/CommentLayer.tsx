import { useRef, useState } from "react";
import { authorArgs } from "@/lib/author";
import { askText } from "@/lib/dialogs";
import { t } from "@/lib/i18n";
import { type Tool, useDocs } from "@/lib/store";

export type CommentStyle = { color: string; width: number; stamp: string };

type Point = [number, number];
type Draft =
  | { kind: "drag"; from: Point; to: Point }
  | { kind: "ink"; strokes: Point[][] }
  | { kind: "text"; rect: [number, number, number, number]; type: "note" | "textbox"; text: string };

const round = (p: Point): Point => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100];

/**
 * Drawing comments on one page: notes, text boxes, rectangles, ovals, lines, arrows, freehand
 * ink and stamps, in points from the top-left of the page.
 */
export function CommentLayer({ doc, page, zoom, tool, style }: { doc: number; page: number; zoom: number; tool: Tool; style: CommentStyle }) {
  const edit = useDocs((s) => s.edit);
  const [draft, setDraft] = useState<Draft | null>(null);
  const draftRef = useRef<Draft | null>(null);
  draftRef.current = draft;
  const drawing = ["comment-rect", "comment-oval", "comment-line", "comment-arrow", "comment-textbox", "comment-ink", "redact-area", "add-link"].includes(tool) || tool.startsWith("form-");
  const clicking = ["comment-note", "comment-stamp"].includes(tool);
  if (!drawing && !clicking) return null;

  const at = (e: React.PointerEvent | React.MouseEvent): Point => {
    const r = e.currentTarget.getBoundingClientRect();
    return [(e.clientX - r.left) / zoom, (e.clientY - r.top) / zoom];
  };
  const add = (args: Record<string, unknown>) => edit(doc, "comment_add", { page, color: style.color, ...authorArgs(), ...args });

  /** A link over `rect`: a web address, or a page of this document. */
  const addLink = async (rect: [number, number, number, number]) => {
    const target = await askText({ title: t("Link hinzufügen"), message: t("Webadresse (z. B. https://…) oder Seitenzahl in diesem Dokument:"), ok: t("Hinzufügen"), placeholder: "https://" });
    if (!target?.trim()) return;
    const value = target.trim();
    const page_ = /^\d+$/.test(value) ? Number(value) : null;
    await edit(doc, "link_add", { page, rect, ...(page_ ? { to_page: page_ } : { url: /^[a-z]+:/i.test(value) ? value : `https://${value}` }) });
  };

  /** A new form field of `type` over `rect`; list fields ask for their entries first. */
  const addField = async (type: string, rect: [number, number, number, number]) => {
    const args: Record<string, unknown> = { page, rect, type };
    if (type === "combo" || type === "list") {
      const items = await askText({ title: t("Einträge"), message: t("Einträge der Liste, mit Komma getrennt:"), ok: t("Hinzufügen"), placeholder: t("Ja, Nein, Vielleicht") });
      if (items === null) return;
      args.options = items.split(",").map((s) => s.trim()).filter(Boolean);
    }
    if (type === "radio") {
      const group = await askText({ title: t("Optionsfeld"), message: t("Name der Gruppe (Optionsfelder einer Gruppe schließen sich gegenseitig aus). Leer lassen für eine neue Gruppe:"), ok: t("Hinzufügen"), placeholder: t("Gruppe1") });
      if (group === null) return;
      if (group.trim()) args.group = group.trim();
    }
    if (type === "button") args.caption = t("Schaltfläche");
    await edit(doc, "form_add_field", args);
  };

  const finishText = (d: Extract<Draft, { kind: "text" }>) => {
    setDraft(null);
    if (!d.text.trim()) return;
    if (d.type === "note") void add({ type: "note", at: [d.rect[0], d.rect[1]], contents: d.text });
    else void add({ type: "textbox", rect: d.rect, contents: d.text, font_size: 12, color: style.color });
  };

  return (
    <div
      className="absolute inset-0 z-10"
      style={{ cursor: "crosshair" }}
      onPointerDown={(e) => {
        if (e.button !== 0 || e.target !== e.currentTarget) return;
        if (draft?.kind === "text") {
          finishText(draft);
          return;
        }
        const p = at(e);
        if (tool === "comment-note") {
          setDraft({ kind: "text", type: "note", rect: [p[0], p[1], p[0] + 220, p[1] + 90], text: "" });
          return;
        }
        if (tool === "comment-stamp") {
          void add({ type: "stamp", at: round(p), stamp: style.stamp });
          return;
        }
        e.currentTarget.setPointerCapture(e.pointerId);
        setDraft(tool === "comment-ink" ? { kind: "ink", strokes: [[p]] } : { kind: "drag", from: p, to: p });
      }}
      onPointerMove={(e) => {
        const d = draftRef.current;
        if (!d) return;
        const p = at(e);
        if (d.kind === "drag") setDraft({ ...d, to: p });
        else if (d.kind === "ink") {
          const strokes = d.strokes.slice();
          strokes[strokes.length - 1] = [...(strokes[strokes.length - 1] ?? []), p];
          setDraft({ kind: "ink", strokes });
        }
      }}
      onPointerUp={() => {
        const d = draftRef.current;
        if (!d || d.kind === "text") return;
        if (d.kind === "ink") {
          setDraft(null);
          const strokes = d.strokes.filter((s) => s.length > 1).map((s) => s.map(round));
          if (strokes.length) void add({ type: "ink", strokes, width: style.width });
          return;
        }
        const [x0, y0] = d.from;
        const [x1, y1] = d.to;
        if (Math.hypot(x1 - x0, y1 - y0) < 3) {
          setDraft(null);
          return;
        }
        const rect = [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)].map((v) => Math.round(v * 100) / 100) as [number, number, number, number];
        setDraft(null);
        if (tool === "redact-area") void edit(doc, "redact_mark", { page, rect, ...authorArgs() });
        else if (tool === "add-link") void addLink(rect);
        else if (tool.startsWith("form-")) void addField(tool.slice(5), rect);
        else if (tool === "comment-rect") void add({ type: "rectangle", rect, width: style.width });
        else if (tool === "comment-oval") void add({ type: "oval", rect, width: style.width });
        else if (tool === "comment-line") void add({ type: "line", from: round(d.from), to: round(d.to), width: style.width });
        else if (tool === "comment-arrow") void add({ type: "arrow", from: round(d.from), to: round(d.to), width: style.width });
        else if (tool === "comment-textbox") setDraft({ kind: "text", type: "textbox", rect, text: "" });
      }}
    >
      <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
        {draft?.kind === "drag" &&
          (tool === "comment-line" || tool === "comment-arrow" ? (
            <line x1={draft.from[0] * zoom} y1={draft.from[1] * zoom} x2={draft.to[0] * zoom} y2={draft.to[1] * zoom} stroke={style.color} strokeWidth={style.width * zoom} />
          ) : tool === "comment-oval" ? (
            <ellipse
              cx={((draft.from[0] + draft.to[0]) / 2) * zoom}
              cy={((draft.from[1] + draft.to[1]) / 2) * zoom}
              rx={(Math.abs(draft.to[0] - draft.from[0]) / 2) * zoom}
              ry={(Math.abs(draft.to[1] - draft.from[1]) / 2) * zoom}
              fill="none"
              stroke={style.color}
              strokeWidth={style.width * zoom}
            />
          ) : (
            <rect
              x={Math.min(draft.from[0], draft.to[0]) * zoom}
              y={Math.min(draft.from[1], draft.to[1]) * zoom}
              width={Math.abs(draft.to[0] - draft.from[0]) * zoom}
              height={Math.abs(draft.to[1] - draft.from[1]) * zoom}
              fill="none"
              stroke={tool === "redact-area" ? "#D1242F" : tool === "add-link" || tool.startsWith("form-") ? "#0B5FCC" : style.color}
              strokeWidth={tool === "redact-area" ? 2 : style.width * zoom}
              strokeDasharray={tool === "comment-textbox" ? "4 3" : undefined}
            />
          ))}
        {draft?.kind === "ink" &&
          draft.strokes.map((s, i) => (
            <polyline
              // biome-ignore lint/suspicious/noArrayIndexKey: strokes are drawn in order and never reordered
              key={i}
              points={s.map((p) => `${p[0] * zoom},${p[1] * zoom}`).join(" ")}
              fill="none"
              stroke={style.color}
              strokeWidth={style.width * zoom}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
      </svg>
      {draft?.kind === "text" && (
        <div
          className="absolute z-20 flex flex-col gap-1"
          style={{ left: draft.rect[0] * zoom, top: draft.rect[1] * zoom }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <textarea
            autoFocus
            value={draft.text}
            placeholder={draft.type === "note" ? t("Notiz schreiben …") : t("Text eingeben …")}
            onChange={(e) => setDraft({ ...draft, text: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Escape") setDraft(null);
              if (e.key === "Enter" && e.ctrlKey) finishText(draft);
            }}
            className="resize rounded border-2 border-brand bg-[#fffbe6] p-1.5 text-sm text-black shadow-lg outline-none"
            style={{ width: Math.max(180, (draft.rect[2] - draft.rect[0]) * zoom), height: Math.max(70, (draft.rect[3] - draft.rect[1]) * zoom) }}
          />
          <div className="flex gap-1">
            <button type="button" className="h-7 rounded bg-brand px-2 text-xs text-white" onClick={() => finishText(draft)}>
              {t("Übernehmen (Strg+Enter)")}
            </button>
            <button type="button" className="h-7 rounded border border-line bg-surface px-2 text-xs" onClick={() => setDraft(null)}>
              {t("Abbrechen")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
