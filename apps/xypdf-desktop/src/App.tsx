import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { Combine, FileText, FolderOpen, Home as HomeIcon, Loader2, Settings as SettingsIcon, Wrench, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { AllTools } from "./components/AllTools";
import { ToolDialog } from "./components/ToolDialogs";
import { closeDialog, showAllTools, showDialog, useUi } from "./lib/ui";
import { CombineDialog } from "./components/CombineDialog";
import { ContextMenuHost } from "./components/ContextMenu";
import { Home, type HomeAction } from "./components/Home";
import { DialogHost } from "./components/Modal";
import { Organizer } from "./components/Organizer";
import { Settings } from "./components/Settings";
import { cn, IconButton, Logo } from "./components/ui";
import { UpdateCard } from "./components/UpdateCard";
import { Viewer } from "./components/Viewer";
import { startupFiles } from "./lib/engine";
import { ask } from "./lib/dialogs";
import { clearSelection, selectedText } from "./lib/text";
import { useActiveDoc, useDocs } from "./lib/store";
import { openSearch } from "./lib/search";
import { checkForUpdate, useUpdates } from "./lib/updater";
import { t } from "@/lib/i18n";

const isPdf = (path: string) => path.toLowerCase().endsWith(".pdf");

export function App() {
  const { docs, activeId, error, notice, busy, open, close, activate, dismissError, save, edit } = useDocs();
  const active = useActiveDoc();
  // A selection belongs to the page it was made on: switching documents drops it.
  useEffect(() => clearSelection(), [activeId]);
  const [settings, setSettings] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [combining, setCombining] = useState<string[] | null>(null);
  const { dialog, allTools } = useUi();

  /** A start-screen tool: pick the file first when it needs one, then go to its mode or dialog. */
  const runHomeAction = async (action: HomeAction) => {
    if ("combine" in action) return setCombining([]);
    if ("allTools" in action) return showAllTools();
    const picked = await openDialog({ multiple: false, filters: [{ name: t("PDF-Dokumente"), extensions: ["pdf"] }] });
    if (typeof picked !== "string") return;
    await open([picked]);
    const id = useDocs.getState().activeId;
    if (id === null) return;
    if ("mode" in action) useDocs.getState().update(id, { mode: action.mode, tool: action.mode === "comment" ? "comment-highlight" : action.mode === "edit" ? "edit-text" : action.mode === "redact" ? "redact-text" : "select" });
    else showDialog(action.dialog);
  };

  const pickFiles = useCallback(async () => {
    const picked = await openDialog({ multiple: true, directory: false, filters: [{ name: t("PDF-Dokumente"), extensions: ["pdf"] }] });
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

  // The webview's own context menu ("Save image as", "Inspect") is off; text fields keep theirs.
  useEffect(() => {
    const onMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable='true']")) return;
      e.preventDefault();
    };
    window.addEventListener("contextmenu", onMenu);
    return () => window.removeEventListener("contextmenu", onMenu);
  }, []);

  // F11: full screen (Escape leaves it).
  useEffect(() => {
    const onKey = async (e: KeyboardEvent) => {
      const w = getCurrentWindow();
      if (e.key === "F1" && useDocs.getState().activeId !== null) {
        e.preventDefault();
        showDialog("shortcuts");
      } else if (e.key === "F11") {
        e.preventDefault();
        await w.setFullscreen(!(await w.isFullscreen()));
      } else if (e.key === "Escape" && !document.querySelector('[role="dialog"]') && (await w.isFullscreen())) await w.setFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Back and forward: mouse buttons 4 and 5, Alt+Left and Alt+Right. An open dialog closes first.
  useEffect(() => {
    const navigate = (direction: "back" | "forward") => {
      if (document.querySelector('[role="dialog"]')) {
        if (direction === "back") window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        return;
      }
      const { goBack, goForward } = useDocs.getState();
      if (direction === "back") goBack();
      else goForward();
    };
    const onMouse = (e: MouseEvent) => {
      if (e.button !== 3 && e.button !== 4) return;
      // The webview would otherwise take the buttons for its own (empty) page history.
      e.preventDefault();
      if (e.type === "mouseup") navigate(e.button === 3 ? "back" : "forward");
    };
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
      e.preventDefault();
      navigate(e.key === "ArrowLeft" ? "back" : "forward");
    };
    window.addEventListener("mousedown", onMouse);
    window.addEventListener("mouseup", onMouse);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onMouse);
      window.removeEventListener("mouseup", onMouse);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  // Closing the window with unsaved changes asks first.
  useEffect(() => {
    const window = getCurrentWindow();
    const unlisten = window.onCloseRequested(async (e) => {
      const dirty = useDocs.getState().docs.filter((d) => d.dirty);
      if (!dirty.length) return;
      e.preventDefault();
      const choice = await ask({
        title: t("Ungespeicherte Änderungen"),
        message:
          dirty.length === 1
            ? t("„{name}“ hat ungespeicherte Änderungen. Trotzdem beenden?", { name: dirty[0]?.name ?? "" })
            : t("{n} Dokumente haben ungespeicherte Änderungen. Trotzdem beenden?", { n: dirty.length }),
        buttons: [
          { id: "quit", label: t("Beenden ohne Speichern"), danger: true },
          { id: "cancel", label: t("Abbrechen"), primary: true },
        ],
      });
      if (choice === "quit") await window.destroy();
    });
    return () => void unlisten.then((f) => f());
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey) return;
      const key = e.key.toLowerCase();
      if (key === "c" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) && selectedText()) {
        void navigator.clipboard.writeText(selectedText());
      } else if (key === "f" && activeId !== null) openSearch(activeId);
      else if (key === "p" && activeId !== null) showDialog("print");
      else if (key === "o") void pickFiles();
      else if (key === "s" && activeId !== null) void save(activeId, e.shiftKey);
      else if (key === "z" && activeId !== null && !(e.target instanceof HTMLInputElement)) void edit(activeId, e.shiftKey ? "edit_redo" : "edit_undo");
      else if (key === "y" && activeId !== null && !(e.target instanceof HTMLInputElement)) void edit(activeId, "edit_redo");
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
  }, [pickFiles, close, activate, save, edit, activeId, docs]);

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-10 shrink-0 items-stretch border-b border-line bg-panel pr-1">
        <button
          type="button"
          onClick={() => activate(null)}
          aria-label={t("Start")}
          title={t("Start")}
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
              {d.dirty && <span className="h-2 w-2 shrink-0 rounded-full bg-brand group-hover:hidden" title={t("Ungespeicherte Änderungen")} />}
              <IconButton
                label={t("Schließen (Strg+W)")}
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
            <FolderOpen size={15} /> {t("Öffnen")}
          </button>
          <button type="button" onClick={() => setCombining([])} className="flex items-center gap-1.5 px-3 text-sm text-muted hover:text-ink">
            <Combine size={15} /> {t("Zusammenfügen")}
          </button>
          <button type="button" onClick={() => showAllTools()} className="flex items-center gap-1.5 px-3 text-sm text-muted hover:text-ink">
            <Wrench size={15} /> {t("Alle Werkzeuge")}
          </button>
        </div>
        {busy > 0 && <Loader2 size={16} className="my-auto mr-2 animate-spin text-brand" aria-label={t("Arbeitet …")} />}
        <IconButton label={t("Einstellungen")} className="my-auto" onClick={() => setSettings(true)}>
          <SettingsIcon size={17} />
        </IconButton>
      </header>

      {error && (
        <div role="alert" className="flex items-center gap-3 border-b border-line bg-[color-mix(in_srgb,var(--color-danger)_10%,var(--color-surface))] px-4 py-2 text-sm">
          <span className="flex-1">{error}</span>
          <IconButton label={t("Meldung schließen")} onClick={dismissError}>
            <X size={16} />
          </IconButton>
        </div>
      )}

      {notice && (
        <div role="status" className="border-b border-line bg-brand-soft px-4 py-2 text-sm text-brand">
          {notice}
        </div>
      )}

      {active ? (
        active.mode === "organize" ? (
          <Organizer key={active.id} doc={active} />
        ) : (
          <Viewer key={active.id} doc={active} />
        )
      ) : (
        <Home onOpen={() => void pickFiles()} onCombine={() => setCombining([])} onTool={(action) => void runHomeAction(action)} />
      )}

      {dragging && (
        <div className="pointer-events-none fixed inset-2 z-50 flex items-center justify-center rounded-xl border-2 border-dashed border-brand bg-brand-soft/80 text-lg font-medium text-brand">
          {t("PDF loslassen zum Öffnen")}
        </div>
      )}
      <UpdateCard />
      {settings && <Settings onClose={() => setSettings(false)} />}
      {combining && <CombineDialog initial={combining} onClose={() => setCombining(null)} />}
      {allTools && <AllTools doc={active} onClose={() => showAllTools(false)} />}
      {dialog && active && <ToolDialog name={dialog} doc={active} onClose={closeDialog} />}
      <DialogHost />
      <ContextMenuHost />
    </div>
  );
}
