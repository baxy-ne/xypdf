import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { ArrowDown, ArrowUp, FilePlus2, FileText, X } from "lucide-react";
import { useState } from "react";
import { tool } from "@/lib/engine";
import { t } from "@/lib/i18n";
import { fileName, useDocs } from "@/lib/store";
import { Modal } from "./Modal";
import { Button, IconButton } from "./ui";

const FILTERS = [
  { name: t("PDFs, Bilder und Office-Dateien"), extensions: ["pdf", "png", "jpg", "jpeg", "tif", "tiff", "gif", "bmp", "jp2", "txt", "docx", "doc", "xlsx", "xls", "pptx", "ppt", "odt", "ods", "odp", "rtf"] },
  { name: t("PDF-Dokumente"), extensions: ["pdf"] },
];

/** Combine several files, in an order the user sets, into one new PDF. */
export function CombineDialog({ initial, onClose }: { initial: string[]; onClose: () => void }) {
  const { task, open } = useDocs();
  const [files, setFiles] = useState<string[]>(initial);

  const add = async () => {
    const picked = await openDialog({ multiple: true, filters: FILTERS });
    if (picked) setFiles((f) => [...f, ...(Array.isArray(picked) ? picked : [picked])]);
  };

  const moveBy = (i: number, by: number) =>
    setFiles((f) => {
      const next = [...f];
      const [item] = next.splice(i, 1);
      if (item !== undefined) next.splice(i + by, 0, item);
      return next;
    });

  const combine = async () => {
    const first = files[0];
    const folder = first ? first.replace(/[\\/][^\\/]*$/, "") : undefined;
    const outName = t("Zusammengefügt.pdf");
    const picked = await saveDialog({ defaultPath: folder ? `${folder}\\${outName}` : outName, filters: [{ name: t("PDF-Dokument"), extensions: ["pdf"] }] });
    if (!picked) return;
    const out = picked.toLowerCase().endsWith(".pdf") ? picked : `${picked}.pdf`;
    const ok = await task(() => tool("doc_combine", { paths: files, out, open: false }));
    if (ok) {
      onClose();
      await open([out]);
    }
  };

  return (
    <Modal
      title={t("Dateien zusammenfügen")}
      wide
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t("Abbrechen")}</Button>
          <Button variant="primary" disabled={files.length < 2} onClick={() => void combine()}>
            {t("Zusammenfügen")}
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-muted">
        {t(
          "Die Dateien werden in dieser Reihenfolge zu einem PDF zusammengefügt. Bilder und Textdateien werden dabei in PDF umgewandelt, Word-, Excel- und PowerPoint-Dateien mit deinem installierten Microsoft Office (oder LibreOffice).",
        )}
      </p>
      {files.length > 0 ? (
        <ul className="mb-3 overflow-hidden rounded-lg border border-line">
          {files.map((f, i) => (
            <li key={`${f}-${i}`} className="flex items-center gap-2 border-b border-line px-3 py-1.5 last:border-b-0">
              <span className="w-6 text-right text-xs text-muted tabular-nums">{i + 1}</span>
              <FileText size={16} className="shrink-0 text-danger" />
              <span className="min-w-0 flex-1 truncate text-sm" title={f}>
                {fileName(f)}
              </span>
              <IconButton label={t("Nach oben")} disabled={i === 0} onClick={() => moveBy(i, -1)}>
                <ArrowUp size={15} />
              </IconButton>
              <IconButton label={t("Nach unten")} disabled={i === files.length - 1} onClick={() => moveBy(i, 1)}>
                <ArrowDown size={15} />
              </IconButton>
              <IconButton label={t("Entfernen")} onClick={() => setFiles((all) => all.filter((_, j) => j !== i))}>
                <X size={15} />
              </IconButton>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-3 rounded-lg border border-dashed border-line p-6 text-center text-sm text-muted">{t("Noch keine Dateien ausgewählt.")}</p>
      )}
      <Button onClick={() => void add()}>
        <FilePlus2 size={15} /> {t("Dateien hinzufügen")}
      </Button>
    </Modal>
  );
}
