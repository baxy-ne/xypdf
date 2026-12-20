import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { openPath } from "@tauri-apps/plugin-opener";
import { FolderOpen } from "lucide-react";
import { useState } from "react";
import { tool } from "@/lib/engine";
import { type OpenDoc, pageRanges, useDocs } from "@/lib/store";
import { Modal } from "./Modal";
import { Button } from "./ui";

type Way = "every" | "before" | "bookmarks" | "size";

/** Split the document into several files in a folder. */
export function SplitDialog({ doc, onClose }: { doc: OpenDoc; onClose: () => void }) {
  const task = useDocs((s) => s.task);
  const n = doc.pages.length;
  const starts = doc.selection.filter((p) => p > 1);
  const [way, setWay] = useState<Way>(starts.length ? "before" : "every");
  const [every, setEvery] = useState(Math.max(1, Math.min(n - 1, 1)));
  const [maxMb, setMaxMb] = useState(10);
  const [folder, setFolder] = useState<string | null>(() => (doc.path ? doc.path.replace(/[\\/][^\\/]*$/, "") : null));
  const [done, setDone] = useState<string[] | null>(null);

  const pickFolder = async () => {
    const picked = await openDialog({ directory: true, defaultPath: folder ?? undefined });
    if (typeof picked === "string") setFolder(picked);
  };

  const split = async () => {
    if (!folder) return;
    const args: Record<string, unknown> = { doc: doc.id, out_dir: folder };
    if (way === "every") args.every = every;
    if (way === "before") args.before = starts;
    if (way === "bookmarks") args.bookmarks = true;
    if (way === "size") args.max_mb = maxMb;
    const result = await task(() => tool<{ files?: { path: string }[] }>("doc_split", args));
    if (result) setDone((result.files ?? []).map((f) => f.path));
  };

  const option = (value: Way, label: string, extra?: React.ReactNode, disabled = false) => (
    <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-line p-3 has-[:checked]:border-brand has-[:checked]:bg-brand-soft has-[:disabled]:cursor-default has-[:disabled]:opacity-50">
      <input type="radio" name="split" className="accent-brand" checked={way === value} disabled={disabled} onChange={() => setWay(value)} />
      <span className="flex-1">{label}</span>
      {extra}
    </label>
  );

  if (done) {
    return (
      <Modal
        title="Aufgeteilt"
        onClose={onClose}
        footer={
          <>
            {folder && <Button onClick={() => void openPath(folder)}>Ordner öffnen</Button>}
            <Button variant="primary" onClick={onClose}>
              Fertig
            </Button>
          </>
        }
      >
        <p className="text-sm">„{doc.name}" wurde in {done.length || "mehrere"} Dateien aufgeteilt.</p>
        {done.length > 0 && (
          <ul className="mt-3 max-h-48 overflow-y-auto rounded-md border border-line text-sm">
            {done.map((f) => (
              <li key={f} className="truncate border-b border-line px-3 py-1.5 last:border-b-0">
                {f.split(/[\\/]/).pop()}
              </li>
            ))}
          </ul>
        )}
      </Modal>
    );
  }

  return (
    <Modal
      title="PDF aufteilen"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Abbrechen</Button>
          <Button variant="primary" disabled={!folder || (way === "before" && !starts.length)} onClick={() => void split()}>
            Aufteilen
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-2">
        {option(
          "every",
          "Alle",
          <span className="flex items-center gap-2 text-sm">
            <input
              type="number"
              min={1}
              max={Math.max(1, n - 1)}
              value={every}
              onChange={(e) => setEvery(Math.max(1, Number(e.target.value) || 1))}
              className="h-8 w-16 rounded border border-line bg-surface text-center"
            />
            Seiten eine neue Datei
          </span>,
        )}
        {option("before", starts.length ? `Vor den ausgewählten Seiten (${pageRanges(starts)})` : "Vor den ausgewählten Seiten (keine Seite ab 2 ausgewählt)", undefined, !starts.length)}
        {option("bookmarks", "An den Lesezeichen der obersten Ebene")}
        {option(
          "size",
          "Nach Dateigröße, höchstens",
          <span className="flex items-center gap-2 text-sm">
            <input
              type="number"
              min={1}
              value={maxMb}
              onChange={(e) => setMaxMb(Math.max(1, Number(e.target.value) || 1))}
              className="h-8 w-16 rounded border border-line bg-surface text-center"
            />
            MB
          </span>,
        )}
        <div className="mt-3 text-sm font-medium">Speichern in</div>
        <div className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate rounded-md border border-line bg-panel px-3 py-2 text-sm">{folder ?? "Kein Ordner gewählt"}</span>
          <Button onClick={() => void pickFolder()}>
            <FolderOpen size={15} /> Ändern
          </Button>
        </div>
        <p className="text-xs text-muted">Die Dateien heißen „{doc.name.replace(/\.pdf$/i, "")}-part1.pdf", „…-part2.pdf" usw.</p>
      </div>
    </Modal>
  );
}
