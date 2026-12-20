import { MessageSquare, Pencil, Reply, Trash2, X } from "lucide-react";
import { useState } from "react";
import { authorArgs } from "@/lib/author";
import { t } from "@/lib/i18n";
import { type Rect, useToolData } from "@/lib/pageData";
import { type OpenDoc, useDocs } from "@/lib/store";
import { Button, cn, IconButton } from "./ui";

type Comment = {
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

/** The comments of a document: jump to one, change its text, reply, delete. */
export function CommentsPanel({ doc, onClose }: { doc: OpenDoc; onClose: () => void }) {
  const { update, edit } = useDocs();
  const data = useToolData<{ comments: Comment[] }>(doc.id, doc.revision, "comment_list", {});
  const [editing, setEditing] = useState<{ id: string; text: string; reply: boolean } | null>(null);
  const comments = data?.comments ?? [];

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
        {comments.map((c) => (
          <div
            key={c.id}
            className={cn("mb-2 rounded-lg border bg-surface p-2.5 text-sm", doc.page === c.page ? "border-brand/40" : "border-line")}
            onClick={() => update(doc.id, { scrollTo: c.page })}
          >
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: c.color ?? "#999" }} />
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
