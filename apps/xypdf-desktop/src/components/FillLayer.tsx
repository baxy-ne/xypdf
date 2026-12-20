import { useState } from "react";
import { authorArgs } from "@/lib/author";
import { t } from "@/lib/i18n";
import type { MarkKind } from "@/lib/signature";
import { type Tool, useDocs } from "@/lib/store";

const MARKS: Partial<Record<Tool, string>> = {
  "fill-check": "check",
  "fill-cross": "cross",
  "fill-dot": "dot",
  "fill-line": "line",
  "fill-date": "date",
};

/**
 * Fill & Sign on one page: a click places the chosen tool's text, mark, date or signature
 * at that point (points from the top-left of the page).
 */
export function FillLayer({
  doc,
  page,
  zoom,
  tool,
  fontSize,
  placeMark,
}: {
  doc: number;
  page: number;
  zoom: number;
  tool: Tool;
  fontSize: number;
  placeMark: (kind: MarkKind, page: number, at: [number, number]) => void;
}) {
  const edit = useDocs((s) => s.edit);
  const [draft, setDraft] = useState<{ x: number; y: number; text: string } | null>(null);
  if (!tool.startsWith("fill-")) return null;

  const commit = () => {
    if (draft?.text.trim()) void edit(doc, "fill_sign_add", { page, type: "text", at: [draft.x, draft.y], text: draft.text, font_size: fontSize, ...authorArgs() });
    setDraft(null);
  };

  const onClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    const r = e.currentTarget.getBoundingClientRect();
    const at: [number, number] = [(e.clientX - r.left) / zoom, (e.clientY - r.top) / zoom];
    if (draft) {
      commit();
      return;
    }
    if (tool === "fill-text") setDraft({ x: at[0], y: at[1] - fontSize * 0.6, text: "" });
    else if (tool === "fill-signature") placeMark("signature", page, at);
    else if (tool === "fill-initials") placeMark("initials", page, at);
    else {
      const type = MARKS[tool];
      if (type) void edit(doc, "fill_sign_add", { page, type, at, ...(type === "date" ? { font_size: fontSize } : {}), ...authorArgs() });
    }
  };

  return (
    <div className="absolute inset-0 z-10" style={{ cursor: tool === "fill-text" ? "text" : "crosshair" }} onClick={onClick}>
      {draft && (
        <input
          autoFocus
          value={draft.text}
          placeholder={t("Text eingeben")}
          onChange={(e) => setDraft({ ...draft, text: e.target.value })}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") setDraft(null);
          }}
          className="absolute rounded-sm border border-brand bg-white/90 px-0.5 text-black outline-none"
          style={{
            left: draft.x * zoom,
            top: draft.y * zoom,
            fontSize: fontSize * zoom,
            fontFamily: "Helvetica, Arial, sans-serif",
            width: Math.max(120, (draft.text.length + 2) * fontSize * 0.6 * zoom),
          }}
        />
      )}
    </div>
  );
}
