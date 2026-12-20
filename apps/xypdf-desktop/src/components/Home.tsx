import type { LucideIcon } from "lucide-react";
import { Clock, Combine, EyeOff, FileDown, FileText, FolderOpen, LayoutGrid, Lock, MessageSquare, Minimize2, PenLine, Pencil, ScanText, Wrench } from "lucide-react";
import type { DialogName } from "./ToolDialogs";
import type { Mode } from "@/lib/store";
import { useDocs } from "@/lib/store";
import { t } from "@/lib/i18n";
import { Button, Logo } from "./ui";

function fileName(path: string) {
  return path.split(/[\\/]/).pop() ?? path;
}

function folder(path: string) {
  const parts = path.split(/[\\/]/);
  parts.pop();
  return parts.join("\\");
}

export type HomeAction = { mode: Mode } | { dialog: DialogName } | { combine: true } | { allTools: true };

const TILES: [string, string, LucideIcon, HomeAction, string][] = [
  [t("Bearbeiten"), t("Text und Bilder ändern"), Pencil, { mode: "edit" }, "#0B5FCC"],
  [t("Ausfüllen & Unterschreiben"), t("Formulare ausfüllen, unterschreiben"), PenLine, { mode: "fill" }, "#7C3AED"],
  [t("Kommentieren"), t("Markieren, Notizen, Stempel"), MessageSquare, { mode: "comment" }, "#D97706"],
  [t("Seiten organisieren"), t("Drehen, löschen, sortieren"), LayoutGrid, { mode: "organize" }, "#059669"],
  [t("Zusammenfügen"), t("Mehrere Dateien zu einem PDF"), Combine, { combine: true }, "#0891B2"],
  [t("Exportieren"), t("In Word, Bilder, Text"), FileDown, { dialog: "export" }, "#2563EB"],
  [t("Schwärzen"), t("Inhalte endgültig entfernen"), EyeOff, { mode: "redact" }, "#DC2626"],
  [t("Schützen"), t("Passwort setzen oder entfernen"), Lock, { dialog: "protect" }, "#4B5563"],
  [t("Verkleinern"), t("Dateigröße reduzieren"), Minimize2, { dialog: "compress" }, "#16A34A"],
  [t("Text erkennen"), t("Scans durchsuchbar machen (OCR)"), ScanText, { dialog: "ocr" }, "#9333EA"],
  [t("Alle Werkzeuge"), t("Über 200 Funktionen"), Wrench, { allTools: true }, "#334155"],
];

export function Home({ onOpen, onCombine, onTool }: { onOpen: () => void; onCombine: () => void; onTool: (action: HomeAction) => void }) {
  const recent = useDocs((s) => s.recent);
  const open = useDocs((s) => s.open);
  return (
    <div className="flex min-h-0 flex-1 justify-center overflow-y-auto bg-canvas">
      <div className="flex w-full max-w-3xl flex-col gap-8 px-8 py-14">
        <div className="flex items-center gap-4">
          <Logo size={56} />
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">{t("Willkommen bei xypdf")}</h1>
            <p className="mt-1 text-muted">{t("PDFs lesen, organisieren und bearbeiten. Lokal, ohne Konto.")}</p>
          </div>
        </div>

        <div className="flex flex-col items-center gap-4 rounded-xl border-2 border-dashed border-line bg-surface px-8 py-12 text-center">
          <FileText size={40} className="text-brand" strokeWidth={1.5} />
          <div>
            <p className="text-base font-medium">{t("PDF hierher ziehen")}</p>
            <p className="text-sm text-muted">{t("oder eine Datei auswählen")}</p>
          </div>
          <Button variant="primary" onClick={onOpen}>
            <FolderOpen size={16} /> {t("PDF öffnen")}
            <span className="ml-1 text-xs font-normal opacity-75">{t("Strg O")}</span>
          </Button>
          <Button onClick={onCombine}>
            <Combine size={16} /> {t("Dateien zusammenfügen")}
          </Button>
        </div>

        <section>
          <h2 className="mb-2 text-sm font-semibold text-muted">{t("Werkzeuge")}</h2>
          <div className="grid auto-rows-fr grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {TILES.map(([title, hint, Icon, action, color]) => (
              <button
                key={title}
                type="button"
                onClick={() => onTool(action)}
                className="flex items-start gap-3 rounded-xl border border-line bg-surface p-3 text-left transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-brand"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white" style={{ background: color }}>
                  <Icon size={18} />
                </span>
                <span className="min-w-0 hyphens-auto break-words">
                  <span className="block text-sm leading-snug font-medium">{title}</span>
                  <span className="mt-0.5 block text-xs text-muted">{hint}</span>
                </span>
              </button>
            ))}
          </div>
        </section>

        {recent.length > 0 && (
          <section>
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-muted">
              <Clock size={14} /> {t("Zuletzt geöffnet")}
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
