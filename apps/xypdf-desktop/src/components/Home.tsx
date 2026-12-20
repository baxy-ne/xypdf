import { Clock, Combine, FileText, FolderOpen } from "lucide-react";
import { useDocs } from "@/lib/store";
import { Button, Logo } from "./ui";

function fileName(path: string) {
  return path.split(/[\\/]/).pop() ?? path;
}

function folder(path: string) {
  const parts = path.split(/[\\/]/);
  parts.pop();
  return parts.join("\\");
}

export function Home({ onOpen, onCombine }: { onOpen: () => void; onCombine: () => void }) {
  const recent = useDocs((s) => s.recent);
  const open = useDocs((s) => s.open);
  return (
    <div className="flex min-h-0 flex-1 justify-center overflow-y-auto bg-canvas">
      <div className="flex w-full max-w-3xl flex-col gap-8 px-8 py-14">
        <div className="flex items-center gap-4">
          <Logo size={56} />
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">Willkommen bei xypdf</h1>
            <p className="mt-1 text-muted">PDFs lesen, organisieren und bearbeiten. Lokal, ohne Konto.</p>
          </div>
        </div>

        <div className="flex flex-col items-center gap-4 rounded-xl border-2 border-dashed border-line bg-surface px-8 py-12 text-center">
          <FileText size={40} className="text-brand" strokeWidth={1.5} />
          <div>
            <p className="text-base font-medium">PDF hierher ziehen</p>
            <p className="text-sm text-muted">oder eine Datei auswählen</p>
          </div>
          <Button variant="primary" onClick={onOpen}>
            <FolderOpen size={16} /> PDF öffnen
            <span className="ml-1 text-xs font-normal opacity-75">Strg O</span>
          </Button>
          <Button onClick={onCombine}>
            <Combine size={16} /> Dateien zusammenfügen
          </Button>
        </div>

        {recent.length > 0 && (
          <section>
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-muted">
              <Clock size={14} /> Zuletzt geöffnet
            </h2>
            <ul className="overflow-hidden rounded-xl border border-line bg-surface">
              {recent.map((path) => (
                <li key={path} className="border-b border-line last:border-b-0">
                  <button
                    type="button"
                    onClick={() => open([path])}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-panel focus-visible:bg-panel focus-visible:outline-none"
                  >
                    <FileText size={18} className="shrink-0 text-danger" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{fileName(path)}</span>
                      <span className="block truncate text-xs text-muted">{folder(path)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
