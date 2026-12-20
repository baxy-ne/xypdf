import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { openPath } from "@tauri-apps/plugin-opener";
import { tempDir } from "@tauri-apps/api/path";
import { Download, ExternalLink, FileText, Paperclip, Pencil, Trash2 } from "lucide-react";
import { askText } from "@/lib/dialogs";
import { tool } from "@/lib/engine";
import { t } from "@/lib/i18n";
import { useToolData } from "@/lib/pageData";
import { type OpenDoc, useDocs } from "@/lib/store";
import { openContextMenu } from "./ContextMenu";
import { Button } from "./ui";

type Attachment = { key: string; name: string; description: string | null; size: number | null };

/** The document's attachments: open, save, describe, delete; attach new files. */
export function Attachments({ doc }: { doc: OpenDoc }) {
  const { edit, task, open } = useDocs();
  const info = useToolData<{ attachments: Attachment[] }>(doc.id, doc.revision, "doc_info", {});
  const list = info?.attachments ?? [];

  const add = async () => {
    const picked = await openDialog({ multiple: true });
    for (const path of Array.isArray(picked) ? picked : picked ? [picked] : []) await edit(doc.id, "attachment_add", { path });
  };
  const saveAs = async (a: Attachment) => {
    const path = await saveDialog({ defaultPath: a.name });
    if (path) await task(() => tool("attachment_save", { doc: doc.id, key: a.key, path }));
  };
  /** Opens an attachment: a PDF in a new tab, anything else with its usual program. */
  const view = async (a: Attachment) => {
    const dir = await tempDir();
    const safe = a.name.replace(/[\\/:*?"<>|]/g, "_");
    const path = `${dir}${dir.endsWith("\\") || dir.endsWith("/") ? "" : "\\"}xypdf-${Date.now()}-${safe}`;
    const ok = await task(() => tool("attachment_save", { doc: doc.id, key: a.key, path }));
    if (!ok) return;
    if (/\.pdf$/i.test(a.name)) await open([path]);
    else await openPath(path);
  };
  const describe = async (a: Attachment) => {
    const text = await askText({ title: t("Beschreibung"), message: t("Beschreibung für „{name}“:", { name: a.name }), ok: t("Übernehmen"), placeholder: a.description ?? "" });
    if (text !== null) await edit(doc.id, "attachment_edit", { key: a.key, description: text });
  };
  const kb = (b: number | null) => (b === null ? "" : b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1048576).toFixed(1)} MB`);

  return (
    <div className="flex flex-col gap-1 px-2">
      <Button variant="ghost" className="mb-1 h-8 justify-start px-2" onClick={() => void add()}>
        <Paperclip size={15} /> {t("Datei anhängen")}
      </Button>
      {list.length === 0 && <p className="px-2 py-6 text-center text-sm text-muted">{t("Keine Anhänge.")}</p>}
      {list.map((a) => (
        <div
          key={a.key}
          className="group flex cursor-default items-start gap-2 rounded px-2 py-1.5 text-sm hover:bg-black/5 dark:hover:bg-white/5"
          onDoubleClick={() => void view(a)}
          onContextMenu={(e) =>
            openContextMenu(e, [
              { label: t("Öffnen"), icon: ExternalLink, onSelect: () => void view(a) },
              { label: t("Speichern unter …"), icon: Download, onSelect: () => void saveAs(a) },
              { label: t("Beschreibung …"), icon: Pencil, onSelect: () => void describe(a) },
              "separator",
              { label: t("Löschen"), icon: Trash2, danger: true, onSelect: () => void edit(doc.id, "attachment_delete", { name: a.name }) },
            ])
          }
        >
          <FileText size={16} className="mt-0.5 shrink-0 text-muted" />
          <span className="min-w-0 flex-1">
            <span className="block truncate" title={a.name}>
              {a.name}
            </span>
            <span className="block truncate text-xs text-muted">
              {kb(a.size)}
              {a.description ? ` · ${a.description}` : ""}
            </span>
          </span>
          <button type="button" title={t("Speichern unter")} className="opacity-0 group-hover:opacity-100" onClick={() => void saveAs(a)}>
            <Download size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
