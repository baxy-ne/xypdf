import { MessageSquare, Pencil, Reply, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { authorArgs } from "@/lib/author";
import { t } from "@/lib/i18n";
import type { Rect } from "@/lib/pageData";
import { type OpenDoc, useDocs } from "@/lib/store";
import { Button, cn, IconButton } from "./ui";

/** Which comment is picked (clicked, on the page or in the list) and which one the mouse is over,
 *  so the page marks it and the list shows its card. `scroll` asks the list to bring it into view. */
export const useCommentFocus = create<{ doc: number; picked: string | null; hover: string | null; scroll: number }>()(() => ({ doc: 0, picked: null, hover: null, scroll: 0 }));

export type Comment = {
  id: string;
  index: number;
  page: number;
  type: string;
  author: string | null;
  contents: string | null;
  color: string | null;
  modified: string | null;
  rect: Rect;
  replies?: Comment[];
};

const TYPE_NAMES: Record<string, string> = {
  Text: t("Notiz"),
  Highlight: t("Hervorhebung"),
  Underline: t("Unterstreichung"),
  StrikeOut: t("Durchstreichung"),
  Squiggly: t("Wellenlinie"),
  FreeText: t("Textfeld"),
  Square: t("Rechteck"),
  Circle: t("Oval"),
  Line: t("Linie"),
  Ink: t("Freihand"),
  Stamp: t("Stempel"),
  Polygon: t("Vieleck"),
  PolyLine: t("Linienzug"),
  Caret: t("Einfügung"),
  FileAttachment: t("Anhang"),
};

/** The number badge a comment has both on the page and in the list, in its colour. */
export function CommentNumber({ n, color, active, className }: { n: number; color: string | null; active?: boolean; className?: string }) {
  return (
    <span
      className={cn(
        "flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full border-2 bg-white px-1 text-[10px] leading-none font-bold text-black shadow-sm",
        active && "scale-125 ring-2 ring-brand",
        className,
      )}
      style={{ borderColor: color ?? "#999" }}
    >
      {n}
    </span>
  );
}

/** The numbers and outlines of one page's comments: a click on a number picks the comment and
 *  shows its card in the list; the picked one (or the one under the mouse in the list) is outlined. */
export function CommentMarks({ doc, comments, zoom }: { doc: number; comments: { c: Comment; n: number }[]; zoom: number }) {
  const focus = useCommentFocus();
  const active = (id: string) => focus.doc === doc && (focus.picked === id || focus.hover === id);
  return (
    <div className="pointer-events-none absolute inset-0 z-30">
      {comments.map(({ c, n }) => {
        const [x0, y0, x1, y1] = c.rect;
        return (
          <div key={c.id}>
            {active(c.id) && (
              <div
                className="absolute animate-pulse rounded-sm border-2 border-brand"
                style={{ left: x0 * zoom - 3, top: y0 * zoom - 3, width: (x1 - x0) * zoom + 6, height: (y1 - y0) * zoom + 6 }}
              />
            )}
            <button
              type="button"
              title={c.contents || (TYPE_NAMES[c.type] ?? c.type)}
              className="pointer-events-auto absolute cursor-pointer"
              style={{ left: x1 * zoom - 6, top: y0 * zoom - 12 }}
              onPointerDown={(e) => e.stopPropagation()}
              onMouseEnter={() => useCommentFocus.setState({ doc, hover: c.id })}
              onMouseLeave={() => useCommentFocus.setState({ hover: null })}
              onClick={() => useCommentFocus.setState((s) => ({ doc, picked: c.id, scroll: s.scroll + 1 }))}
            >
              <CommentNumber n={n} color={c.color} active={active(c.id)} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

/** The comments of a document: jump to one, change its text, reply, delete. */
export function CommentsPanel({ doc, comments, onClose }: { doc: OpenDoc; comments: Comment[]; onClose: () => void }) {
  const { update, edit } = useDocs();
  const [editing, setEditing] = useState<{ id: string; text: string; reply: boolean } | null>(null);
  const focus = useCommentFocus();
  const cards = useRef(new Map<string, HTMLDivElement>());
  // A number clicked on the page: bring its card into view.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once per click on a number (`scroll`), not on hover
  useEffect(() => {
    if (focus.doc === doc.id && focus.picked) cards.current.get(focus.picked)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [focus.scroll]);

  const save = async () => {
    if (!editing) return;
    const e = editing;
    setEditing(null);
    if (e.reply) await edit(doc.id, "comment_reply", { id: e.id, text: e.text, ...authorArgs() });
    else await edit(doc.id, "comment_edit", { id: e.id, contents: e.text });
  };

  const editor = (
    <div className="mt-2 flex flex-col gap-1.5" onClick={(e) => e.stopPropagation()}>
      <textarea
        autoFocus
        value={editing?.text ?? ""}
        onChange={(e) => editing && setEditing({ ...editing, text: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === "Enter" && e.ctrlKey) void save();
          if (e.key === "Escape") setEditing(null);
        }}
        className="h-20 resize-y rounded border border-line bg-surface p-1.5 text-sm outline-none focus:border-brand"
      />
      <div className="flex justify-end gap-1">
        <Button className="h-7 px-2 text-xs" onClick={() => setEditing(null)}>
          {t("Abbrechen")}
        </Button>
        <Button variant="primary" className="h-7 px-2 text-xs" onClick={() => void save()}>
          {editing?.reply ? t("Antworten") : t("Speichern")}
        </Button>
      </div>
    </div>
  );

  return (
    <aside className="flex w-[300px] shrink-0 flex-col border-l border-line bg-panel">
      <div className="flex h-10 items-center justify-between border-b border-line px-3">
        <span className="text-sm font-semibold">{t("Kommentare ({n})", { n: comments.length })}</span>
        <IconButton label={t("Kommentarliste schließen")} onClick={onClose}>
          <X size={16} />
        </IconButton>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {comments.length === 0 && (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-muted">
            <MessageSquare size={28} strokeWidth={1.5} />
            {t("Noch keine Kommentare. Wähle oben ein Werkzeug und markiere Text oder klicke auf die Seite.")}
          </div>
        )}
        {comments.map((c, i) => (
          <div
            key={c.id}
            ref={(el) => {
              if (el) cards.current.set(c.id, el);
              else cards.current.delete(c.id);
            }}
            className={cn(
              "mb-2 cursor-pointer rounded-lg border bg-surface p-2.5 text-sm transition-shadow",
              focus.doc === doc.id && focus.picked === c.id ? "border-brand ring-2 ring-brand/40" : doc.page === c.page ? "border-brand/40" : "border-line",
            )}
            onMouseEnter={() => useCommentFocus.setState({ doc: doc.id, hover: c.id })}
            onMouseLeave={() => useCommentFocus.setState({ hover: null })}
            onClick={() => {
              useCommentFocus.setState({ doc: doc.id, picked: c.id });
              update(doc.id, { scrollTo: c.page });
            }}
          >
            <div className="flex items-center gap-2">
              <CommentNumber n={i + 1} color={c.color} />
              <span className="font-medium">{TYPE_NAMES[c.type] ?? c.type}</span>
              <span className="text-xs text-muted">{t("S. {page}", { page: c.page })}</span>
              <div className="flex-1" />
              <IconButton label={t("Text bearbeiten")} className="h-6 w-6" onClick={(e) => (e.stopPropagation(), setEditing({ id: c.id, text: c.contents ?? "", reply: false }))}>
                <Pencil size={13} />
              </IconButton>
              <IconButton label={t("Antworten")} className="h-6 w-6" onClick={(e) => (e.stopPropagation(), setEditing({ id: c.id, text: "", reply: true }))}>
                <Reply size={13} />
              </IconButton>
              <IconButton label={t("Löschen")} className="h-6 w-6 hover:text-danger" onClick={(e) => (e.stopPropagation(), void edit(doc.id, "comment_delete", { id: c.id }))}>
                <Trash2 size={13} />
              </IconButton>
            </div>
            <div className="mt-0.5 text-xs text-muted">
              {c.author ?? t("Unbekannt")}
              {c.modified ? ` · ${c.modified}` : ""}
            </div>
            {c.contents && editing?.id !== c.id && <p className="mt-1.5 whitespace-pre-wrap">{c.contents}</p>}
            {editing?.id === c.id && !editing.reply && editor}
            {(c.replies ?? []).map((r) => (
              <div key={r.id} className="mt-2 border-l-2 border-line pl-2">
                <div className="text-xs text-muted">{r.author ?? t("Unbekannt")}</div>
                <p className="whitespace-pre-wrap">{r.contents}</p>
              </div>
            ))}
            {editing?.id === c.id && editing.reply && editor}
          </div>
        ))}
      </div>
    </aside>
  );
}
