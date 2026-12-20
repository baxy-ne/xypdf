import { BookmarkPlus, ChevronRight, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { askText } from "@/lib/dialogs";
import { t } from "@/lib/i18n";
import { useToolData } from "@/lib/pageData";
import { type OpenDoc, useDocs } from "@/lib/store";
import { openContextMenu } from "./ContextMenu";
import { Button, cn } from "./ui";

type Bookmark = { path: number[]; title: string; page: number | null; open: boolean; bold?: boolean; italic?: boolean; color?: [number, number, number]; children: Bookmark[] };

/** The document's bookmarks: jump with a click; add, rename and delete. */
export function Bookmarks({ doc }: { doc: OpenDoc }) {
  const { update, edit } = useDocs();
  const data = useToolData<{ bookmarks: Bookmark[] }>(doc.id, doc.revision, "bookmark_list", { limit: 1000 });
  const [closed, setClosed] = useState<Set<string>>(new Set());

  const add = async () => {
    const title = await askText({ title: t("Lesezeichen hinzufügen"), message: t("Lesezeichen für Seite {page}:", { page: doc.page }), ok: t("Hinzufügen"), placeholder: t("Titel") });
    if (title?.trim()) await edit(doc.id, "bookmark_add", { title: title.trim(), page: doc.page, top: 0 });
  };
  const rename = async (b: Bookmark) => {
    const title = await askText({ title: t("Lesezeichen umbenennen"), message: t("Neuer Titel:"), ok: t("Umbenennen"), placeholder: b.title });
    if (title?.trim()) await edit(doc.id, "bookmark_rename", { path: b.path, title: title.trim() });
  };

  const render = (list: Bookmark[], depth: number) =>
    list.map((b) => {
      const key = b.path.join(".");
      const open = b.children.length > 0 && !closed.has(key);
      return (
        <div key={key}>
          <div
            className={cn("group flex cursor-default items-center gap-1 rounded px-1 py-1 text-sm hover:bg-black/5 dark:hover:bg-white/5", b.page === doc.page && "text-brand")}
            style={{ paddingLeft: 4 + depth * 14 }}
            onClick={() => b.page && update(doc.id, { scrollTo: b.page })}
            onContextMenu={(e) =>
              openContextMenu(e, [
                { label: t("Umbenennen"), icon: Pencil, onSelect: () => void rename(b) },
                { label: t("Löschen"), icon: Trash2, danger: true, onSelect: () => void edit(doc.id, "bookmark_delete", { path: b.path }) },
              ])
            }
          >
            <button
              type="button"
              aria-label={open ? t("Zuklappen") : t("Aufklappen")}
              className={cn("flex h-4 w-4 shrink-0 items-center justify-center", !b.children.length && "invisible")}
              onClick={(e) => {
                e.stopPropagation();
                setClosed((s) => {
                  const n = new Set(s);
                  if (n.has(key)) n.delete(key);
                  else n.add(key);
                  return n;
                });
              }}
            >
              <ChevronRight size={13} className={cn("transition-transform", open && "rotate-90")} />
            </button>
            <span className={cn("min-w-0 flex-1 truncate", b.bold && "font-semibold", b.italic && "italic")} title={b.title}>
              {b.title}
            </span>
            {b.page && <span className="text-xs text-muted tabular-nums">{b.page}</span>}
          </div>
          {open && render(b.children, depth + 1)}
        </div>
      );
    });

  const list = data?.bookmarks ?? [];
  return (
    <div className="flex flex-col gap-1 px-2">
      <Button variant="ghost" className="mb-1 h-8 justify-start px-2" onClick={() => void add()}>
        <BookmarkPlus size={15} /> {t("Lesezeichen für Seite {page}", { page: doc.page })}
      </Button>
      {list.length ? render(list, 0) : <p className="px-2 py-6 text-center text-sm text-muted">{t("Dieses Dokument hat keine Lesezeichen.")}</p>}
    </div>
  );
}
