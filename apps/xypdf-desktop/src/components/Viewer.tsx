import {
  BookOpen,
  Bookmark,
  ChevronDown,
  Keyboard,
  Maximize,
  Files,
  Layers as LayersIcon,
  Paperclip,
  ChevronLeft,
  ChevronRight,
  FileDown,
  GitCompare,
  FileText,
  LayoutGrid,
  Lock,
  Minimize2,
  MoveHorizontal,
  PanelLeft,
  Printer,
  RotateCcw,
  RotateCw,
  ScanText,
  Search,
  ShieldCheck,
  Stamp,
  Wrench,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { t, tc } from "@/lib/i18n";
import { showAllTools, showDialog } from "@/lib/ui";
import { openSearch } from "@/lib/search";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { type FormField, useToolData } from "@/lib/pageData";
import { authorArgs } from "@/lib/author";
import { type MarkKind, markArgs, type SavedMark, savedMark } from "@/lib/signature";
import { nextZoom, type OpenDoc, useDocs, ZOOM_MAX, ZOOM_MIN } from "@/lib/store";
import { openContextMenu } from "./ContextMenu";
import { DocActions } from "./DocActions";
import { Attachments } from "./Attachments";
import { Bookmarks } from "./Bookmarks";
import { Layers } from "./Layers";
import { CommentLayer, type CommentStyle } from "./CommentLayer";
import { type Comment, CommentMarks, CommentsPanel, useCommentFocus } from "./CommentsPanel";
import { EditLayer, type TextStyle } from "./EditLayer";
import { FieldOutlines, FieldPanel } from "./FormDesign";
import { type Markup, TextLayer } from "./TextLayer";
import { FillLayer } from "./FillLayer";
import { FormLayer, widgetsOn } from "./FormLayer";
import { ModeBar, ModeTools } from "./ModeBar";
import { PageView } from "./PageView";
import { SearchBar, SearchHits } from "./SearchBar";
import { SignatureDialog } from "./SignatureDialog";
import { SignatureBanner } from "./Signatures";
import { Button, cn, IconButton } from "./ui";

const STYLE_KEY = "xypdf.textStyle";
const FILL_SIZE_KEY = "xypdf.fillFontSize";
const COMMENT_STYLE_KEY = "xypdf.commentStyle";

function loadCommentStyle(): CommentStyle {
  const fallback: CommentStyle = { color: "#FFE14D", width: 2, stamp: "approved" };
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(COMMENT_STYLE_KEY) ?? "{}") };
  } catch {
    return fallback;
  }
}

const MARKUPS: Partial<Record<string, Markup>> = { "comment-highlight": "highlight", "comment-underline": "underline", "comment-strikeout": "strikeout" };

function loadStyle(): TextStyle {
  const fallback: TextStyle = { size: 12, font: "helvetica", color: "#000000", bold: false, italic: false };
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(STYLE_KEY) ?? "{}") };
  } catch {
    return fallback;
  }
}

const PAGE_GAP = 16;
const PAD = 32;
const THUMB_WIDTH = 132;

export function Viewer({ doc }: { doc: OpenDoc }) {
  const update = useDocs((s) => s.update);
  const edit = useDocs((s) => s.edit);
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const [thumbScroller, setThumbScroller] = useState<HTMLDivElement | null>(null);
  const [sidebar, setSidebar] = useState(true);
  const [sideTab, setSideTab] = useState<"pages" | "bookmarks" | "attachments" | "layers">("pages");
  const [pageInput, setPageInput] = useState(String(doc.page));
  const visibility = useRef(new Map<number, number>());
  const current = useRef(doc.page);
  current.current = doc.page;
  const widest = Math.max(1, ...doc.pages.map((p) => p.width));
  const tallest = Math.max(1, ...doc.pages.map((p) => p.height));
  const [textStyle, setTextStyleState] = useState(loadStyle);
  const setTextStyle = (next: TextStyle) => {
    setTextStyleState(next);
    localStorage.setItem(STYLE_KEY, JSON.stringify(next));
  };
  const [fillSize, setFillSizeState] = useState(() => Number(localStorage.getItem(FILL_SIZE_KEY)) || 11);
  const setFillSize = (v: number) => {
    setFillSizeState(v);
    localStorage.setItem(FILL_SIZE_KEY, String(v));
  };
  const [commentStyle, setCommentStyleState] = useState(loadCommentStyle);
  const setCommentStyle = (next: CommentStyle) => {
    setCommentStyleState(next);
    localStorage.setItem(COMMENT_STYLE_KEY, JSON.stringify(next));
  };
  const [commentsOpen, setCommentsOpen] = useState(true);
  const [selectedField, setSelectedField] = useState<string | null>(null);
  const markup = doc.mode === "comment" ? (MARKUPS[doc.tool] ?? null) : null;
  const [signing, setSigning] = useState<{ kind: MarkKind; page: number; at: [number, number] } | null>(null);

  // Form fields, filled in place in every mode but Edit.
  const forms = useToolData<{ fields: FormField[] }>(doc.id, doc.revision, "form_fields", {}, doc.mode !== "edit");
  // In comment mode every comment carries a number, on its page and in the list.
  const commentData = useToolData<{ comments: Comment[] }>(doc.id, doc.revision, "comment_list", {}, doc.mode === "comment");
  const comments = useMemo(() => commentData?.comments ?? [], [commentData]);
  const commentsByPage = useMemo(() => {
    const map = new Map<number, { c: Comment; n: number }[]>();
    comments.forEach((c, i) => map.set(c.page, [...(map.get(c.page) ?? []), { c, n: i + 1 }]));
    return map;
  }, [comments]);
  // A number clicked on the page opens the list, which then shows that comment.
  const pickedFromPage = useCommentFocus((s) => s.scroll);
  useEffect(() => {
    if (pickedFromPage) setCommentsOpen(true);
  }, [pickedFromPage]);
  const fieldsByPage = useMemo(() => {
    const map = new Map<number, ReturnType<typeof widgetsOn>>();
    for (const p of doc.pages) {
      const on = widgetsOn(forms?.fields ?? [], p.page);
      if (on.length) map.set(p.page, on);
    }
    return map;
  }, [forms, doc.pages]);

  /** Places the saved signature or initials, or asks for them first. */
  const placeMark = (kind: MarkKind, page: number, at: [number, number]) => {
    const mark = savedMark(kind);
    if (mark) void place(kind, mark, page, at);
    else setSigning({ kind, page, at });
  };
  const place = (kind: MarkKind, mark: SavedMark, page: number, at: [number, number]) => edit(doc.id, "fill_sign_add", { page, type: kind, at, ...markArgs(mark), ...authorArgs() });

  // Fit width follows the window size.
  useLayoutEffect(() => {
    if (!scroller || !doc.fitWidth) return;
    const fit = () => {
      const columns = doc.spread ? 2 : 1;
      const available = (scroller.clientWidth - 2 * PAD - (columns - 1) * PAGE_GAP) / columns;
      const byWidth = available / widest;
      const byPage = Math.min(byWidth, (scroller.clientHeight - 2 * PAD) / tallest);
      const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, doc.fitPage ? byPage : byWidth));
      if (Math.abs(zoom - doc.zoom) > 0.001) update(doc.id, { zoom });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [scroller, doc.fitWidth, doc.fitPage, doc.spread, doc.id, doc.zoom, widest, tallest, update]);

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
    (direction: 1 | -1) => update(doc.id, { zoom: nextZoom(doc.zoom, direction), fitWidth: false, fitPage: false }),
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
      else if (e.ctrlKey && e.key === "0") update(doc.id, { fitWidth: true, fitPage: false });
      else if (e.ctrlKey && e.key === "9") update(doc.id, { fitWidth: true, fitPage: true });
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
        <IconButton label={sidebar ? t("Seitenleiste ausblenden") : t("Seitenleiste einblenden")} onClick={() => setSidebar((v) => !v)}>
          <PanelLeft size={18} />
        </IconButton>
        <DocActions doc={doc} />
        <IconButton label={t("Vorherige Seite")} disabled={doc.page <= 1} onClick={() => goTo(doc.page - 1)}>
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
            aria-label={t("Seite")}
            value={pageInput}
            onChange={(e) => setPageInput(e.target.value)}
            onFocus={(e) => e.target.select()}
            className="h-7 w-12 rounded border border-line bg-surface text-center tabular-nums outline-none focus:border-brand"
          />
          <span className="text-muted tabular-nums">{t("von {n}", { n: doc.pages.length })}</span>
        </form>
        <IconButton label={t("Nächste Seite")} disabled={doc.page >= doc.pages.length} onClick={() => goTo(doc.page + 1)}>
          <ChevronRight size={18} />
        </IconButton>
        <div className="mx-2 h-5 w-px bg-line" />
        <IconButton label={t("Verkleinern (Strg −)")} disabled={doc.zoom <= ZOOM_MIN} onClick={() => zoomBy(-1)}>
          <ZoomOut size={18} />
        </IconButton>
        <span className="w-14 text-center text-sm tabular-nums">{Math.round(doc.zoom * 100)} %</span>
        <IconButton label={t("Vergrößern (Strg +)")} disabled={doc.zoom >= ZOOM_MAX} onClick={() => zoomBy(1)}>
          <ZoomIn size={18} />
        </IconButton>
        <IconButton
          label={t("An Breite anpassen (Strg 0)")}
          className={cn(doc.fitWidth && !doc.fitPage && "bg-brand-soft text-brand")}
          onClick={() => update(doc.id, { fitWidth: true, fitPage: false })}
        >
          <MoveHorizontal size={18} />
        </IconButton>
        <IconButton label={t("Ganze Seite (Strg 9)")} className={cn(doc.fitPage && "bg-brand-soft text-brand")} onClick={() => update(doc.id, { fitWidth: true, fitPage: true })}>
          <Maximize size={18} />
        </IconButton>
        <IconButton label={doc.spread ? t("Eine Seite") : t("Zwei Seiten nebeneinander")} className={cn(doc.spread && "bg-brand-soft text-brand")} onClick={() => update(doc.id, { spread: !doc.spread })}>
          <BookOpen size={18} />
        </IconButton>
        <IconButton label={t("Seite drehen")} onClick={() => void edit(doc.id, "page_rotate", { pages: [doc.page], degrees: 90 })}>
          <RotateCw size={18} />
        </IconButton>
        <IconButton label={t("Suchen (Strg F)")} onClick={() => openSearch(doc.id)}>
          <Search size={18} />
        </IconButton>
        <IconButton label={t("Drucken (Strg P)")} onClick={() => showDialog("print")}>
          <Printer size={18} />
        </IconButton>
        <Button
          variant="ghost"
          className="h-8 px-2.5"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            openContextMenu({ clientX: r.left, clientY: r.bottom + 4, preventDefault: () => {}, stopPropagation: () => {} }, [
              { label: t("Drucken …"), icon: Printer, onSelect: () => showDialog("print") },
              { label: t("Exportieren (Word, Bilder …)"), icon: FileDown, onSelect: () => showDialog("export") },
              { label: t("Wasserzeichen, Kopf-/Fußzeile, Hintergrund …"), icon: Stamp, onSelect: () => showDialog("design") },
              { label: t("Dateigröße verkleinern …"), icon: Minimize2, onSelect: () => showDialog("compress") },
              { label: t("Text erkennen (OCR) …"), icon: ScanText, onSelect: () => showDialog("ocr") },
              { label: t("Mit älterer Version vergleichen …"), icon: GitCompare, onSelect: () => showDialog("compare") },
              "separator",
              { label: t("Mit Passwort schützen …"), icon: Lock, onSelect: () => showDialog("protect") },
              { label: t("Digital signieren …"), icon: ShieldCheck, onSelect: () => showDialog("sign") },
              "separator",
              { label: t("Dokumenteigenschaften …"), icon: FileText, onSelect: () => showDialog("properties") },
              { label: t("Alle Werkzeuge …"), icon: Wrench, onSelect: () => showAllTools() },
              { label: t("Tastenkürzel (F1)"), icon: Keyboard, onSelect: () => showDialog("shortcuts") },
            ]);
          }}
        >
          <Wrench size={16} /> {t("Werkzeuge")} <ChevronDown size={14} />
        </Button>
        <div className="flex-1" />
        <ModeBar doc={doc} />
      </div>
      <SignatureBanner doc={doc} />
      <SearchBar doc={doc} />
      <ModeTools
        doc={doc}
        fillSize={fillSize}
        setFillSize={setFillSize}
        textStyle={textStyle}
        setTextStyle={setTextStyle}
        onCreateMark={(kind) => setSigning({ kind, page: 0, at: [0, 0] })}
        hasFields={forms ? forms.fields.length > 0 : null}
        commentStyle={commentStyle}
        setCommentStyle={setCommentStyle}
        commentsOpen={commentsOpen}
        toggleComments={() => setCommentsOpen((v) => !v)}
      />

      <div className="flex min-h-0 flex-1">
        {sidebar && (
          <div className={cn("flex shrink-0 flex-col border-r border-line bg-panel", sideTab === "pages" ? "w-[190px]" : "w-[260px]")}>
            <div className="flex shrink-0 gap-1 border-b border-line p-1.5">
              {(
                [
                  ["pages", t("Seiten"), Files],
                  ["bookmarks", t("Lesez."), Bookmark],
                  ["attachments", t("Anhänge"), Paperclip],
                  ["layers", t("Ebenen"), LayersIcon],
                ] as const
              ).map(([tab, label, Icon]) => (
                <button
                  key={tab}
                  type="button"
                  title={tab === "bookmarks" ? t("Lesezeichen") : label}
                  onClick={() => setSideTab(tab)}
                  className={cn("flex flex-1 flex-col items-center gap-0.5 rounded-md py-1 text-[10px]", sideTab === tab ? "bg-surface font-medium text-brand shadow-sm" : "text-muted hover:text-ink")}
                >
                  <Icon size={15} />
                  {label}
                </button>
              ))}
            </div>
            {sideTab !== "pages" ? (
              <div className="min-h-0 flex-1 overflow-y-auto py-2">{sideTab === "bookmarks" ? <Bookmarks doc={doc} /> : sideTab === "attachments" ? <Attachments doc={doc} /> : <Layers doc={doc} />}</div>
            ) : (
          <div ref={setThumbScroller} className="min-h-0 flex-1 overflow-y-auto py-4">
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
                    preview
                    revision={doc.revision}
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
          </div>
        )}

        <div
          ref={setScroller}
          className="min-w-0 flex-1 overflow-auto bg-canvas"
          onContextMenu={(e) => {
            const page = Number((e.target as HTMLElement).closest<HTMLElement>("[data-page]")?.dataset.page ?? doc.page);
            openContextMenu(e, [
              { label: t("Seite {page} nach rechts drehen", { page }), icon: RotateCw, onSelect: () => void edit(doc.id, "page_rotate", { pages: [page], degrees: 90 }) },
              { label: t("Seite {page} nach links drehen", { page }), icon: RotateCcw, onSelect: () => void edit(doc.id, "page_rotate", { pages: [page], degrees: -90 }) },
              "separator",
              { label: t("Seiten organisieren"), icon: LayoutGrid, onSelect: () => update(doc.id, { mode: "organize", selection: [page] }) },
              "separator",
              { label: t("Vergrößern"), icon: ZoomIn, onSelect: () => zoomBy(1) },
              { label: tc("zoom", "Verkleinern"), icon: ZoomOut, onSelect: () => zoomBy(-1) },
              { label: t("An Breite anpassen"), icon: MoveHorizontal, onSelect: () => update(doc.id, { fitWidth: true }) },
            ]);
          }}
        >
          <div
            className={cn("min-w-fit", doc.spread ? "mx-auto grid w-fit grid-cols-2 items-start justify-items-center" : "flex flex-col items-center")}
            style={{ padding: PAD, gap: PAGE_GAP }}
          >
            {doc.pages.map((p) => (
              <PageView
                key={p.page}
                revision={doc.revision}
                doc={doc.id}
                page={p.page}
                width={p.width}
                height={p.height}
                zoom={doc.zoom}
                root={scroller}
                onVisible={onVisible}
              >
                {(near) => (
                  <>
                    <SearchHits doc={doc.id} page={p.page} zoom={doc.zoom} />
                    {(doc.mode === "read" || (doc.mode === "comment" && markup)) && (
                      <TextLayer doc={doc.id} revision={doc.revision} page={p.page} zoom={doc.zoom} near={near} markup={markup} color={markup === "highlight" ? commentStyle.color : undefined} />
                    )}
                    {(doc.mode === "comment" || doc.mode === "redact" || doc.mode === "form" || (doc.mode === "edit" && doc.tool === "add-link")) && (
                      <CommentLayer doc={doc.id} page={p.page} zoom={doc.zoom} tool={doc.tool} style={commentStyle} />
                    )}
                    {doc.mode === "comment" && commentsByPage.has(p.page) && <CommentMarks doc={doc.id} comments={commentsByPage.get(p.page) ?? []} zoom={doc.zoom} />}
                    {doc.mode === "form" && fieldsByPage.has(p.page) && (
                      <FieldOutlines doc={doc.id} widgets={fieldsByPage.get(p.page) ?? []} zoom={doc.zoom} selected={selectedField} onSelect={setSelectedField} />
                    )}
                    {doc.mode === "redact" && doc.tool === "redact-text" && (
                      <TextLayer
                        doc={doc.id}
                        revision={doc.revision}
                        page={p.page}
                        zoom={doc.zoom}
                        near={near}
                        onMarked={(rects) => {
                          void (async () => {
                            for (const rect of rects) await edit(doc.id, "redact_mark", { page: p.page, rect, ...authorArgs() });
                          })();
                        }}
                      />
                    )}
                    {doc.mode === "fill" && <FillLayer doc={doc.id} page={p.page} zoom={doc.zoom} tool={doc.tool} fontSize={fillSize} placeMark={placeMark} />}
                    {/* Fields above the Fill & Sign layer: a click in a field always fills the field. */}
                    {doc.mode !== "edit" && doc.mode !== "form" && fieldsByPage.has(p.page) && (
                      <div className="pointer-events-none absolute inset-0 z-20 [&>*]:pointer-events-auto">
                        <FormLayer doc={doc.id} widgets={fieldsByPage.get(p.page) ?? []} zoom={doc.zoom} />
                      </div>
                    )}
                    {doc.mode === "edit" && (
                      <EditLayer doc={doc.id} revision={doc.revision} page={p.page} zoom={doc.zoom} tool={doc.tool} style={textStyle} near={near} />
                    )}
                  </>
                )}
              </PageView>
            ))}
          </div>
        </div>
        {doc.mode === "comment" && commentsOpen && <CommentsPanel doc={doc} comments={comments} onClose={() => setCommentsOpen(false)} />}
        {doc.mode === "form" && selectedField && forms?.fields.find((f) => f.name === selectedField) && (
          <FieldPanel doc={doc} field={forms.fields.find((f) => f.name === selectedField) as FormField} onClose={() => setSelectedField(null)} />
        )}
      </div>
      {signing && (
        <SignatureDialog
          kind={signing.kind}
          onClose={() => setSigning(null)}
          onDone={(mark) => {
            const s = signing;
            setSigning(null);
            // page 0: only made or changed from the toolbar, not placed.
            if (s.page > 0) void place(s.kind, mark, s.page, s.at);
          }}
        />
      )}
    </div>
  );
}
