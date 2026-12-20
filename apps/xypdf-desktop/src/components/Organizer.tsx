import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { ArrowLeft, FilePlus2, FileOutput, FileX2, RotateCcw, RotateCw, Scissors, SquarePlus, Trash2, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { tool } from "@/lib/engine";
import { t } from "@/lib/i18n";
import { type OpenDoc, pageRanges, useDocs } from "@/lib/store";
import { openContextMenu } from "./ContextMenu";
import { DocActions } from "./DocActions";
import { PageView } from "./PageView";
import { SplitDialog } from "./SplitDialog";
import { Button, cn, IconButton } from "./ui";

const SIZE_KEY = "xypdf.organizeSize";
const SIZE_DEFAULT = 160;
const SIZE_MIN = 60;
const SIZE_MAX = 640;
const clampSize = (v: number) => Math.round(Math.min(SIZE_MAX, Math.max(SIZE_MIN, v)));
const PDF_FILTER = [{ name: t("PDF-Dokument"), extensions: ["pdf"] }];

type Drag = { pages: number[]; x: number; y: number; started: boolean; target: number | null };

/** Organize Pages: a grid of all pages to select, rotate, delete, move, extract, insert and split. */
export function Organizer({ doc }: { doc: OpenDoc }) {
  const { update, edit, task, open } = useDocs();
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const [size, setSizeState] = useState(() => clampSize(Number(localStorage.getItem(SIZE_KEY)) || SIZE_DEFAULT));
  const setSize = useCallback((next: number) => {
    const v = clampSize(next);
    setSizeState(v);
    localStorage.setItem(SIZE_KEY, String(v));
  }, []);
  const zoomBy = useCallback((factor: number) => setSizeState((v) => {
    const next = clampSize(v * factor);
    localStorage.setItem(SIZE_KEY, String(next));
    return next;
  }), []);
  const [anchor, setAnchor] = useState<number | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [splitting, setSplitting] = useState(false);
  const dragRef = useRef<Drag | null>(null);
  dragRef.current = drag;
  const n = doc.pages.length;
  const selection = doc.selection;
  const selected = new Set(selection);
  const insertAt = selection.length ? Math.max(...selection) + 1 : n + 1;

  const select = (pages: number[]) => update(doc.id, { selection: [...new Set(pages)].sort((a, b) => a - b) });

  const onCellClick = (page: number, e: React.MouseEvent) => {
    if (e.shiftKey && anchor !== null) {
      const [a, b] = anchor < page ? [anchor, page] : [page, anchor];
      select(Array.from({ length: b - a + 1 }, (_, i) => a + i));
    } else if (e.ctrlKey || e.metaKey) {
      select(selected.has(page) ? selection.filter((p) => p !== page) : [...selection, page]);
      setAnchor(page);
    } else {
      select([page]);
      setAnchor(page);
    }
  };

  const rotate = (degrees: number, pages = selection) => pages.length && edit(doc.id, "page_rotate", { pages, degrees });

  const remove = async (pages = selection) => {
    if (!pages.length) return;
    if (pages.length >= n) {
      useDocs.getState().fail(t("Ein PDF braucht mindestens eine Seite. Lass mindestens eine Seite übrig."));
      return;
    }
    await edit(doc.id, "page_delete", { pages });
    select([]);
  };

  const extract = async (pages = selection) => {
    if (!pages.length) return;
    const base = doc.name.replace(/\.pdf$/i, "");
    const path = await saveDialog({ defaultPath: t("{name} (Seiten {pages}).pdf", { name: base, pages: pageRanges(pages).replace(/[–,\s]+/g, "-") }), filters: PDF_FILTER });
    if (!path) return;
    const out = path.toLowerCase().endsWith(".pdf") ? path : `${path}.pdf`;
    const ok = await task(() => tool("page_extract", { doc: doc.id, pages, out }));
    if (ok) await open([out]);
  };

  const insertFile = async (at = insertAt) => {
    const picked = await openDialog({ multiple: false, filters: PDF_FILTER });
    if (typeof picked === "string") await edit(doc.id, "page_insert_file", { path: picked, at });
  };

  const insertBlank = async (at = insertAt) => {
    const like = doc.pages[Math.min(at, n) - 1];
    await edit(doc.id, "page_insert_blank", { at, ...(like ? { width: like.width, height: like.height } : {}) });
    select([at]);
  };

  /** Moves `pages` so they land before page `to` (n + 1: at the end) and selects them there. */
  const move = useCallback(
    async (pages: number[], to: number) => {
      const sorted = [...pages].sort((a, b) => a - b);
      const before = sorted.filter((p) => p < to).length;
      const start = to - before;
      if (sorted.every((p, i) => p === start + i)) return;
      await edit(doc.id, "page_move", { pages: sorted, to });
      update(doc.id, { selection: sorted.map((_, i) => start + i) });
    },
    [doc.id, edit, update],
  );

  // Pointer dragging: HTML5 drag and drop is not available while the window takes dropped files.
  useEffect(() => {
    if (!drag) return;
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const started = d.started || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6;
      let target: number | null = null;
      if (started) {
        const cell = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>("[data-cell]");
        if (cell) {
          const page = Number(cell.dataset.cell);
          const rect = cell.getBoundingClientRect();
          target = e.clientX > rect.left + rect.width / 2 ? page + 1 : page;
        }
        // Scroll while dragging near the edges.
        if (scroller) {
          const r = scroller.getBoundingClientRect();
          if (e.clientY < r.top + 40) scroller.scrollBy(0, -12);
          else if (e.clientY > r.bottom - 40) scroller.scrollBy(0, 12);
        }
      }
      setDrag({ ...d, started, target });
    };
    const onUp = () => {
      const d = dragRef.current;
      setDrag(null);
      if (d?.started && d.target !== null) void move(d.pages, d.target);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, { once: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [drag !== null, move, scroller]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ctrl + wheel resizes the previews.
  useEffect(() => {
    if (!scroller) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      zoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1);
    };
    scroller.addEventListener("wheel", onWheel, { passive: false });
    return () => scroller.removeEventListener("wheel", onWheel);
  }, [scroller, zoomBy]);

  // Keyboard: zoom, select all, delete, rotate.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || splitting) return;
      if (e.ctrlKey && (e.key === "+" || e.key === "=")) zoomBy(1.25);
      else if (e.ctrlKey && e.key === "-") zoomBy(0.8);
      else if (e.ctrlKey && e.key === "0") setSize(SIZE_DEFAULT);
      else if (e.ctrlKey && e.key.toLowerCase() === "a") select(doc.pages.map((p) => p.page));
      else if (e.key === "Delete") void remove();
      else if (e.key === "Escape") select([]);
      else if (e.ctrlKey && e.key === "ArrowRight") void rotate(90);
      else if (e.ctrlKey && e.key === "ArrowLeft") void rotate(-90);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const none = selection.length === 0;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-11 shrink-0 flex-wrap items-center gap-1 border-b border-line bg-surface px-2 py-1">
        <Button variant="ghost" className="h-8" onClick={() => update(doc.id, { mode: "read", selection: [] })}>
          <ArrowLeft size={16} /> {t("Zur Ansicht")}
        </Button>
        <div className="mx-1 h-5 w-px bg-line" />
        <DocActions doc={doc} />
        <IconButton label={t("Nach links drehen (Strg ←)")} disabled={none} onClick={() => void rotate(-90)}>
          <RotateCcw size={18} />
        </IconButton>
        <IconButton label={t("Nach rechts drehen (Strg →)")} disabled={none} onClick={() => void rotate(90)}>
          <RotateCw size={18} />
        </IconButton>
        <IconButton label={t("Löschen (Entf)")} disabled={none} onClick={() => void remove()}>
          <Trash2 size={18} />
        </IconButton>
        <div className="mx-1 h-5 w-px bg-line" />
        <Button
          variant="ghost"
          className="h-8"
          disabled={none}
          title={t("Kopiert die ausgewählten Seiten in eine neue PDF-Datei. Dieses Dokument bleibt unverändert.")}
          onClick={() => void extract()}
        >
          <FileOutput size={16} /> {t("Als neue PDF speichern")}
        </Button>
        <Button variant="ghost" className="h-8" onClick={() => void insertFile()}>
          <FilePlus2 size={16} /> {t("Aus Datei einfügen")}
        </Button>
        <Button variant="ghost" className="h-8" onClick={() => void insertBlank()}>
          <SquarePlus size={16} /> {t("Leere Seite")}
        </Button>
        <Button variant="ghost" className="h-8" onClick={() => setSplitting(true)}>
          <Scissors size={16} /> {t("Aufteilen")}
        </Button>
        <div className="flex-1" />
        <span className="mr-3 text-sm text-muted tabular-nums">
          {none ? t("{n} Seiten", { n }) : t("{count} von {n} ausgewählt ({pages})", { count: selection.length, n, pages: pageRanges(selection) })}
        </span>
        <IconButton label={t("Kleiner (Strg −)")} disabled={size <= SIZE_MIN} onClick={() => zoomBy(0.8)}>
          <ZoomOut size={18} />
        </IconButton>
        <input
          type="range"
          min={SIZE_MIN}
          max={SIZE_MAX}
          value={size}
          aria-label={t("Vorschaugröße")}
          title={t("Vorschaugröße (Strg + Mausrad)")}
          className="w-28 accent-brand"
          onChange={(e) => setSize(Number(e.target.value))}
        />
        <IconButton label={t("Größer (Strg +)")} disabled={size >= SIZE_MAX} onClick={() => zoomBy(1.25)}>
          <ZoomIn size={18} />
        </IconButton>
        <button
          type="button"
          title={t("Standardgröße (Strg 0)")}
          onClick={() => setSize(SIZE_DEFAULT)}
          className="w-12 rounded text-center text-sm tabular-nums hover:bg-black/5 dark:hover:bg-white/10"
        >
          {Math.round((size / SIZE_DEFAULT) * 100)} %
        </button>
      </div>

      <div
        ref={setScroller}
        className={cn("min-h-0 flex-1 overflow-y-auto bg-canvas p-6", drag?.started && "cursor-grabbing")}
        onMouseDown={(e) => e.target === e.currentTarget && select([])}
      >
        <div className="grid justify-center gap-x-5 gap-y-6" style={{ gridTemplateColumns: `repeat(auto-fill, ${size + 24}px)` }}>
          {doc.pages.map((p) => {
            const isSelected = selected.has(p.page);
            const dropBefore = drag?.started && drag.target === p.page;
            const dropAfter = drag?.started && drag.target === n + 1 && p.page === n;
            const thumbZoom = Math.min(size / Math.max(1, p.width), (size * 1.3) / Math.max(1, p.height));
            return (
              <div
                key={p.page}
                data-cell={p.page}
                className={cn("group relative flex flex-col items-center gap-2 rounded-lg p-3", isSelected ? "bg-brand-soft" : "hover:bg-black/5 dark:hover:bg-white/5")}
                onClick={(e) => onCellClick(p.page, e)}
                onDoubleClick={() => update(doc.id, { mode: "read", scrollTo: p.page, selection: [] })}
                onContextMenu={(e) => {
                  const pages = isSelected ? selection : [p.page];
                  if (!isSelected) select([p.page]);
                  const one = pages.length === 1;
                  const vars = { page: pages[0] ?? 0, n: pages.length };
                  const last = Math.max(...pages);
                  openContextMenu(e, [
                    { label: one ? t("Seite {page} nach rechts drehen", vars) : t("{n} Seiten nach rechts drehen", vars), icon: RotateCw, onSelect: () => void rotate(90, pages) },
                    { label: one ? t("Seite {page} nach links drehen", vars) : t("{n} Seiten nach links drehen", vars), icon: RotateCcw, onSelect: () => void rotate(-90, pages) },
                    { label: one ? t("Seite {page} als neue PDF speichern", vars) : t("{n} Seiten als neue PDF speichern", vars), icon: FileOutput, onSelect: () => void extract(pages) },
                    "separator",
                    { label: t("Leere Seite davor einfügen"), icon: SquarePlus, onSelect: () => void insertBlank(Math.min(...pages)) },
                    { label: t("Leere Seite danach einfügen"), icon: SquarePlus, onSelect: () => void insertBlank(last + 1) },
                    { label: t("Seiten aus Datei danach einfügen"), icon: FilePlus2, onSelect: () => void insertFile(last + 1) },
                    "separator",
                    { label: one ? t("Seite {page} löschen", vars) : t("{n} Seiten löschen", vars), icon: Trash2, danger: true, onSelect: () => void remove(pages) },
                  ]);
                }}
                onPointerDown={(e) => {
                  if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
                  const pages = isSelected ? selection : [p.page];
                  setDrag({ pages, x: e.clientX, y: e.clientY, started: false, target: null });
                }}
              >
                {dropBefore && <div className="absolute top-3 bottom-8 -left-3 w-1 rounded-full bg-brand" />}
                {dropAfter && <div className="absolute top-3 bottom-8 -right-3 w-1 rounded-full bg-brand" />}
                <div className="flex items-center justify-center" style={{ width: size, height: size * 1.3 }}>
                  <PageView
                    preview
                    revision={doc.revision}
                    doc={doc.id}
                    page={p.page}
                    width={p.width}
                    height={p.height}
                    zoom={thumbZoom}
                    root={scroller}
                    className={cn(isSelected && "ring-2 ring-brand", drag?.started && drag.pages.includes(p.page) && "opacity-40")}
                  />
                </div>
                <span className={cn("text-xs tabular-nums", isSelected ? "font-semibold text-brand" : "text-muted")}>{p.label ?? p.page}</span>
                <div className="absolute top-4 right-4 flex gap-1 rounded-md bg-surface/95 p-0.5 opacity-0 shadow group-hover:opacity-100">
                  <IconButton label={t("Nach links drehen")} className="h-7 w-7" onClick={(e) => (e.stopPropagation(), void rotate(-90, [p.page]))}>
                    <RotateCcw size={15} />
                  </IconButton>
                  <IconButton label={t("Nach rechts drehen")} className="h-7 w-7" onClick={(e) => (e.stopPropagation(), void rotate(90, [p.page]))}>
                    <RotateCw size={15} />
                  </IconButton>
                  <IconButton label={t("Seite löschen")} className="h-7 w-7" onClick={(e) => (e.stopPropagation(), void remove([p.page]))}>
                    <FileX2 size={15} />
                  </IconButton>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {splitting && <SplitDialog doc={doc} onClose={() => setSplitting(false)} />}
    </div>
  );
}
