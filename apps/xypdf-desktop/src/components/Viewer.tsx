import { ChevronLeft, ChevronRight, LayoutGrid, MoveHorizontal, PanelLeft, RotateCcw, RotateCw, ZoomIn, ZoomOut } from "lucide-react";
import { openContextMenu } from "./ContextMenu";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { nextZoom, type OpenDoc, useDocs, ZOOM_MAX, ZOOM_MIN } from "@/lib/store";
import { DocActions } from "./DocActions";
import { PageView } from "./PageView";
import { Button, cn, IconButton } from "./ui";

const PAGE_GAP = 16;
const PAD = 32;
const THUMB_WIDTH = 132;

export function Viewer({ doc }: { doc: OpenDoc }) {
  const update = useDocs((s) => s.update);
  const edit = useDocs((s) => s.edit);
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const [thumbScroller, setThumbScroller] = useState<HTMLDivElement | null>(null);
  const [sidebar, setSidebar] = useState(true);
  const [pageInput, setPageInput] = useState(String(doc.page));
  const visibility = useRef(new Map<number, number>());
  const current = useRef(doc.page);
  current.current = doc.page;
  const widest = Math.max(1, ...doc.pages.map((p) => p.width));

  // Fit width follows the window size.
  useLayoutEffect(() => {
    if (!scroller || !doc.fitWidth) return;
    const fit = () => {
      const available = scroller.clientWidth - 2 * PAD;
      const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, available / widest));
      if (Math.abs(zoom - doc.zoom) > 0.001) update(doc.id, { zoom });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [scroller, doc.fitWidth, doc.id, doc.zoom, widest, update]);

  // Navigation asked for a page: bring it into view.
  useEffect(() => {
    if (doc.scrollTo === null || !scroller) return;
    scroller.querySelector(`[data-page="${doc.scrollTo}"]`)?.scrollIntoView({ block: "start" });
    thumbScroller?.querySelector(`[data-page="${doc.scrollTo}"]`)?.scrollIntoView({ block: "nearest" });
    update(doc.id, { scrollTo: null, page: doc.scrollTo });
  }, [doc.scrollTo, doc.id, scroller, thumbScroller, update]);

  useEffect(() => setPageInput(String(doc.page)), [doc.page]);

  const onVisible = useCallback(
    (page: number, ratio: number) => {
      const seen = visibility.current;
      if (ratio > 0) seen.set(page, ratio);
      else seen.delete(page);
      let best = current.current;
      let bestRatio = -1;
      for (const [p, r] of seen) {
        if (r > bestRatio || (r === bestRatio && p < best)) {
          best = p;
          bestRatio = r;
        }
      }
      if (best !== current.current) update(doc.id, { page: best });
    },
    [doc.id, update],
  );

  const zoomBy = useCallback(
    (direction: 1 | -1) => update(doc.id, { zoom: nextZoom(doc.zoom, direction), fitWidth: false }),
    [doc.id, doc.zoom, update],
  );
  const goTo = useCallback(
    (page: number) => update(doc.id, { scrollTo: Math.min(doc.pages.length, Math.max(1, page)) }),
    [doc.id, doc.pages.length, update],
  );

  // Ctrl + wheel zooms, as in a browser.
  useEffect(() => {
    if (!scroller) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      zoomBy(e.deltaY < 0 ? 1 : -1);
    };
    scroller.addEventListener("wheel", onWheel, { passive: false });
    return () => scroller.removeEventListener("wheel", onWheel);
  }, [scroller, zoomBy]);

  // Keyboard: zoom and page keys.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.ctrlKey && (e.key === "+" || e.key === "=")) zoomBy(1);
      else if (e.ctrlKey && e.key === "-") zoomBy(-1);
      else if (e.ctrlKey && e.key === "0") update(doc.id, { fitWidth: true });
      else if (e.key === "Home" && e.ctrlKey) goTo(1);
      else if (e.key === "End" && e.ctrlKey) goTo(doc.pages.length);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoomBy, goTo, update, doc.id, doc.pages.length]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-11 shrink-0 flex-wrap items-center gap-1 border-b border-line bg-surface px-2 py-1">
        <IconButton label={sidebar ? "Seitenleiste ausblenden" : "Seitenleiste einblenden"} onClick={() => setSidebar((v) => !v)}>
          <PanelLeft size={18} />
        </IconButton>
        <DocActions doc={doc} />
        <IconButton label="Vorherige Seite" disabled={doc.page <= 1} onClick={() => goTo(doc.page - 1)}>
          <ChevronLeft size={18} />
        </IconButton>
        <form
          className="flex items-center gap-1.5 text-sm"
          onSubmit={(e) => {
            e.preventDefault();
            const n = Number.parseInt(pageInput, 10);
            if (Number.isFinite(n)) goTo(n);
          }}
        >
          <input
            aria-label="Seite"
            value={pageInput}
            onChange={(e) => setPageInput(e.target.value)}
            onFocus={(e) => e.target.select()}
            className="h-7 w-12 rounded border border-line bg-surface text-center tabular-nums outline-none focus:border-brand"
          />
          <span className="text-muted tabular-nums">von {doc.pages.length}</span>
        </form>
        <IconButton label="Nächste Seite" disabled={doc.page >= doc.pages.length} onClick={() => goTo(doc.page + 1)}>
          <ChevronRight size={18} />
        </IconButton>
        <div className="mx-2 h-5 w-px bg-line" />
        <IconButton label="Verkleinern (Strg −)" disabled={doc.zoom <= ZOOM_MIN} onClick={() => zoomBy(-1)}>
          <ZoomOut size={18} />
        </IconButton>
        <span className="w-14 text-center text-sm tabular-nums">{Math.round(doc.zoom * 100)} %</span>
        <IconButton label="Vergrößern (Strg +)" disabled={doc.zoom >= ZOOM_MAX} onClick={() => zoomBy(1)}>
          <ZoomIn size={18} />
        </IconButton>
        <IconButton
          label="An Breite anpassen (Strg 0)"
          className={cn(doc.fitWidth && "bg-brand-soft text-brand")}
          onClick={() => update(doc.id, { fitWidth: true })}
        >
          <MoveHorizontal size={18} />
        </IconButton>
        <IconButton label="Seite drehen" onClick={() => void edit(doc.id, "page_rotate", { pages: [doc.page], degrees: 90 })}>
          <RotateCw size={18} />
        </IconButton>
        <div className="flex-1" />
        <Button variant="ghost" className="h-8" onClick={() => update(doc.id, { mode: "organize", selection: [doc.page] })}>
          <LayoutGrid size={16} /> Seiten organisieren
        </Button>
      </div>

      <div className="flex min-h-0 flex-1">
        {sidebar && (
          <div ref={setThumbScroller} className="w-[180px] shrink-0 overflow-y-auto border-r border-line bg-panel py-4">
            <div className="flex flex-col items-center gap-4">
              {doc.pages.map((p) => (
                <button
                  key={p.page}
                  type="button"
                  data-page={p.page}
                  onClick={() => goTo(p.page)}
                  className="flex flex-col items-center gap-1.5 rounded-md p-1.5 outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <PageView
                    key={doc.revision}
                    doc={doc.id}
                    page={p.page}
                    width={p.width}
                    height={p.height}
                    zoom={THUMB_WIDTH / Math.max(1, p.width)}
                    root={thumbScroller}
                    className={cn("ring-offset-2 ring-offset-panel", p.page === doc.page && "ring-2 ring-brand")}
                  />
                  <span className={cn("text-xs tabular-nums", p.page === doc.page ? "font-semibold text-brand" : "text-muted")}>
                    {p.label ?? p.page}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div
          ref={setScroller}
          className="min-w-0 flex-1 overflow-auto bg-canvas"
          onContextMenu={(e) => {
            const page = Number((e.target as HTMLElement).closest<HTMLElement>("[data-page]")?.dataset.page ?? doc.page);
            openContextMenu(e, [
              { label: `Seite ${page} nach rechts drehen`, icon: RotateCw, onSelect: () => void edit(doc.id, "page_rotate", { pages: [page], degrees: 90 }) },
              { label: `Seite ${page} nach links drehen`, icon: RotateCcw, onSelect: () => void edit(doc.id, "page_rotate", { pages: [page], degrees: -90 }) },
              "separator",
              { label: "Seiten organisieren", icon: LayoutGrid, onSelect: () => update(doc.id, { mode: "organize", selection: [page] }) },
              "separator",
              { label: "Vergrößern", icon: ZoomIn, onSelect: () => zoomBy(1) },
              { label: "Verkleinern", icon: ZoomOut, onSelect: () => zoomBy(-1) },
              { label: "An Breite anpassen", icon: MoveHorizontal, onSelect: () => update(doc.id, { fitWidth: true }) },
            ]);
          }}
        >
          <div className="flex min-w-fit flex-col items-center" style={{ padding: PAD, gap: PAGE_GAP }}>
            {doc.pages.map((p) => (
              <PageView
                key={`${p.page}-${doc.revision}`}
                doc={doc.id}
                page={p.page}
                width={p.width}
                height={p.height}
                zoom={doc.zoom}
                root={scroller}
                onVisible={onVisible}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
