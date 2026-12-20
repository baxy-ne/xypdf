import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { FileText, FolderOpen, Home as HomeIcon, Loader2, Settings as SettingsIcon, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Home } from "./components/Home";
import { Settings } from "./components/Settings";
import { cn, IconButton, Logo } from "./components/ui";
import { UpdateCard } from "./components/UpdateCard";
import { Viewer } from "./components/Viewer";
import { startupFiles } from "./lib/engine";
import { useActiveDoc, useDocs } from "./lib/store";
import { checkForUpdate, useUpdates } from "./lib/updater";

const isPdf = (path: string) => path.toLowerCase().endsWith(".pdf");

export function App() {
  const { docs, activeId, error, opening, open, close, activate, dismissError } = useDocs();
  const active = useActiveDoc();
  const [settings, setSettings] = useState(false);
  const [dragging, setDragging] = useState(false);

  const pickFiles = useCallback(async () => {
    const picked = await openDialog({ multiple: true, directory: false, filters: [{ name: "PDF-Dokumente", extensions: ["pdf"] }] });
    if (picked) await open(Array.isArray(picked) ? picked : [picked]);
  }, [open]);

  // Files from the command line, a second start (file association) and drag and drop.
  useEffect(() => {
    void startupFiles().then((files) => {
      if (files.length) void open(files);
    });
    const unlisten = [
      listen<string[]>("open-files", (e) => void open(e.payload)),
      getCurrentWebview().onDragDropEvent((e) => {
        if (e.payload.type === "enter" || e.payload.type === "over") setDragging(true);
        else if (e.payload.type === "leave") setDragging(false);
        else {
          setDragging(false);
          const pdfs = e.payload.paths.filter(isPdf);
          if (pdfs.length) void open(pdfs);
        }
      }),
    ];
    return () => {
      for (const u of unlisten) void u.then((f) => f());
    };
  }, [open]);

  useEffect(() => {
    if (useUpdates.getState().autoCheck) void checkForUpdate(false);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey) return;
      const key = e.key.toLowerCase();
      if (key === "o") void pickFiles();
      else if (key === "w" && activeId !== null) void close(activeId);
      else if (key === "tab" && docs.length > 0) {
        const i = docs.findIndex((d) => d.id === activeId);
        const next = docs[(i + (e.shiftKey ? -1 : 1) + docs.length) % docs.length];
        activate(next?.id ?? null);
      } else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pickFiles, close, activate, activeId, docs]);

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-10 shrink-0 items-stretch border-b border-line bg-panel pr-1">
        <button
          type="button"
          onClick={() => activate(null)}
          aria-label="Start"
          title="Start"
          className={cn("flex w-11 items-center justify-center", activeId === null ? "bg-surface" : "hover:bg-black/5 dark:hover:bg-white/5")}
        >
          {activeId === null ? <Logo size={20} /> : <HomeIcon size={17} />}
        </button>
        <div role="tablist" className="flex min-w-0 flex-1 items-stretch overflow-x-auto">
          {docs.map((d) => (
            <div
              key={d.id}
              role="tab"
              aria-selected={d.id === activeId}
              tabIndex={0}
              title={d.path ?? d.name}
              onClick={() => activate(d.id)}
              onKeyDown={(e) => e.key === "Enter" && activate(d.id)}
              onAuxClick={(e) => e.button === 1 && void close(d.id)}
              className={cn(
                "group flex max-w-[240px] min-w-[120px] cursor-default items-center gap-2 border-r border-line pr-1 pl-3 text-sm",
                d.id === activeId ? "bg-surface font-medium" : "text-muted hover:bg-black/5 dark:hover:bg-white/5",
              )}
            >
              <FileText size={15} className="shrink-0 text-danger" />
              <span className="min-w-0 flex-1 truncate">{d.name}</span>
              <IconButton
                label="Schließen (Strg W)"
                className="h-6 w-6 opacity-0 group-hover:opacity-100 group-aria-selected:opacity-100"
                onClick={(e) => {
                  e.stopPropagation();
                  void close(d.id);
                }}
              >
                <X size={14} />
              </IconButton>
            </div>
          ))}
          <button type="button" onClick={() => void pickFiles()} className="flex items-center gap-1.5 px-3 text-sm text-muted hover:text-ink">
            {opening > 0 ? <Loader2 size={15} className="animate-spin" /> : <FolderOpen size={15} />} Öffnen
          </button>
        </div>
        <IconButton label="Über & Updates" className="my-auto" onClick={() => setSettings(true)}>
          <SettingsIcon size={17} />
        </IconButton>
      </header>

      {error && (
        <div role="alert" className="flex items-center gap-3 border-b border-line bg-[color-mix(in_srgb,var(--color-danger)_10%,var(--color-surface))] px-4 py-2 text-sm">
          <span className="flex-1">{error}</span>
          <IconButton label="Meldung schließen" onClick={dismissError}>
            <X size={16} />
          </IconButton>
        </div>
      )}

      {active ? <Viewer key={active.id} doc={active} /> : <Home onOpen={() => void pickFiles()} />}

      {dragging && (
        <div className="pointer-events-none fixed inset-2 z-50 flex items-center justify-center rounded-xl border-2 border-dashed border-brand bg-brand-soft/80 text-lg font-medium text-brand">
          PDF loslassen zum Öffnen
        </div>
      )}
      <UpdateCard />
      {settings && <Settings onClose={() => setSettings(false)} />}
    </div>
  );
}
