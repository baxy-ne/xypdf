import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { ArrowLeft, FilePlus2, FileOutput, FileX2, RotateCcw, RotateCw, Scissors, SquarePlus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { tool } from "@/lib/engine";
import { type OpenDoc, pageRanges, useDocs } from "@/lib/store";
import { PageView } from "./PageView";
import { SplitDialog } from "./SplitDialog";
import { Button, cn, IconButton } from "./ui";

const SIZE_KEY = "xypdf.organizeSize";
const PDF_FILTER = [{ name: "PDF-Dokument", extensions: ["pdf"] }];

type Drag = { pages: number[]; x: number; y: number; started: boolean; target: number | null };

/** Organize Pages: a grid of all pages to select, rotate, delete, move, extract, insert and split. */
export function Organizer({ doc }: { doc: OpenDoc }) {
  const { update, edit, task, open } = useDocs();
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const [size, setSize] = useState(() => Number(localStorage.getItem(SIZE_KEY)) || 160);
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
      useDocs.getState().fail("Ein PDF braucht mindestens eine Seite. Lass mindestens eine Seite übrig.");
      return;
    }
    await edit(doc.id, "page_delete", { pages });
    select([]);
  };

  const extract = async () => {
    if (!selection.length) return;
    const base = doc.name.replace(/\.pdf$/i, "");
    const path = await saveDialog({ defaultPath: `${base} (Seiten ${pageRanges(selection).replace(/[–,\s]+/g, "-")}).pdf`, filters: PDF_FILTER });
    if (!path) return;
    const out = path.toLowerCase().endsWith(".pdf") ? path : `${path}.pdf`;
    const ok = await task(() => tool("page_extract", { doc: doc.id, pages: selection, out }));
    if (ok) await open([out]);
  };

  const insertFile = async () => {
    const picked = await openDialog({ multiple: false, filters: PDF_FILTER });
    if (typeof picked === "string") await edit(doc.id, "page_insert_file", { path: picked, at: insertAt });
  };

  const insertBlank = async () => {
    const like = doc.pages[Math.min(insertAt, n) - 1];
    await edit(doc.id, "page_insert_blank", { at: insertAt, ...(like ? { width: like.width, height: like.height } : {}) });
    select([insertAt]);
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

  // Keyboard: select all, delete, rotate.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || splitting) return;
      if (e.ctrlKey && e.key.toLowerCase() === "a") select(doc.pages.map((p) => p.page));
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
      <div className="flex h-11 shrink-0 items-center gap-1 border-b border-line bg-surface px-2">
        <Button variant="ghost" className="h-8" onClick={() => update(doc.id, { mode: "read", selection: [] })}>
          <ArrowLeft size={16} /> Zur Ansicht
        </Button>
        <div className="mx-1 h-5 w-px bg-line" />
        <IconButton label="Nach links drehen (Strg ←)" disabled={none} onClick={() => void rotate(-90)}>
          <RotateCcw size={18} />
        </IconButton>
        <IconButton label="Nach rechts drehen (Strg →)" disabled={none} onClick={() => void rotate(90)}>
          <RotateCw size={18} />
        </IconButton>
        <IconButton label="Löschen (Entf)" disabled={none} onClick={() => void remove()}>
          <Trash2 size={18} />
        </IconButton>
        <div className="mx-1 h-5 w-px bg-line" />
        <Button variant="ghost" className="h-8" disabled={none} onClick={() => void extract()}>
          <FileOutput size={16} /> Extrahieren
        </Button>
        <Button variant="ghost" className="h-8" onClick={() => void insertFile()}>
          <FilePlus2 size={16} /> Aus Datei einfügen
        </Button>
        <Button variant="ghost" className="h-8" onClick={() => void insertBlank()}>
          <SquarePlus size={16} /> Leere Seite
        </Button>
        <Button variant="ghost" className="h-8" onClick={() => setSplitting(true)}>
          <Scissors size={16} /> Aufteilen
        </Button>
        <div className="flex-1" />
        <span className="mr-3 text-sm text-muted tabular-nums">
          {none ? `${n} Seiten` : `${selection.length} von ${n} ausgewählt (${pageRanges(selection)})`}
        </span>
        <input
          type="range"
          min={90}
          max={360}
          value={size}
          aria-label="Vorschaugröße"
          className="w-28 accent-brand"
          onChange={(e) => {
            setSize(Number(e.target.value));
            localStorage.setItem(SIZE_KEY, e.target.value);
          }}
        />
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
                    key={doc.revision}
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
                  <IconButton label="Nach links drehen" className="h-7 w-7" onClick={(e) => (e.stopPropagation(), void rotate(-90, [p.page]))}>
                    <RotateCcw size={15} />
                  </IconButton>
                  <IconButton label="Nach rechts drehen" className="h-7 w-7" onClick={(e) => (e.stopPropagation(), void rotate(90, [p.page]))}>
                    <RotateCw size={15} />
                  </IconButton>
                  <IconButton label="Seite löschen" className="h-7 w-7" onClick={(e) => (e.stopPropagation(), void remove([p.page]))}>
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
