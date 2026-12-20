import { ChevronDown, ChevronUp, Loader2, Search, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { t } from "@/lib/i18n";
import { closeSearch, runSearch, stepHit, useSearch } from "@/lib/search";
import { type OpenDoc, useDocs } from "@/lib/store";
import { IconButton } from "./ui";

/** Find in the document: every match is marked on its page; Enter and Shift+Enter step through them. */
export function SearchBar({ doc }: { doc: OpenDoc }) {
  const update = useDocs((s) => s.update);
  const { open, query, hits, current, searching, more, error } = useSearch();
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (open) input.current?.select();
  }, [open]);

  // Searching again after an edit keeps the matches in step with the text.
  useEffect(() => {
    const s = useSearch.getState();
    if (s.open && s.query) void runSearch(doc.id, s.query);
  }, [doc.id, doc.revision]);

  // Bring the current match into view.
  const hit = hits[current];
  useEffect(() => {
    if (!hit) return;
    if (hit.page !== doc.page) update(doc.id, { scrollTo: hit.page });
    const timeout = window.setTimeout(() => document.querySelector("[data-hit-current]")?.scrollIntoView({ block: "center", inline: "nearest" }), 60);
    return () => window.clearTimeout(timeout);
  }, [hit]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;
  return (
    <div className="flex h-10 shrink-0 items-center gap-2 border-b border-line bg-panel px-3">
      <Search size={16} className="text-muted" />
      <input
        ref={input}
        autoFocus
        defaultValue={query}
        placeholder={t("Im Dokument suchen")}
        className="h-7 w-72 rounded border border-line bg-surface px-2 text-sm outline-none focus:border-brand"
        onChange={(e) => {
          const q = e.target.value;
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => void runSearch(doc.id, q), 250);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") stepHit(e.shiftKey ? -1 : 1);
          if (e.key === "Escape") closeSearch();
        }}
      />
      <span className="min-w-28 text-sm text-muted tabular-nums">
        {searching ? (
          <Loader2 size={14} className="animate-spin" />
        ) : error ? (
          <span className="text-danger">{error}</span>
        ) : query ? (
          hits.length ? t("{current} von {n}", { current: current + 1, n: `${hits.length}${more ? "+" : ""}` }) : t("Keine Treffer")
        ) : (
          ""
        )}
      </span>
      <IconButton label={t("Vorheriger Treffer (Umschalt Enter)")} disabled={!hits.length} onClick={() => stepHit(-1)}>
        <ChevronUp size={17} />
      </IconButton>
      <IconButton label={t("Nächster Treffer (Enter)")} disabled={!hits.length} onClick={() => stepHit(1)}>
        <ChevronDown size={17} />
      </IconButton>
      <div className="flex-1" />
      <IconButton label={t("Suche schließen (Esc)")} onClick={closeSearch}>
        <X size={17} />
      </IconButton>
    </div>
  );
}

/** The matches on one page. */
export function SearchHits({ doc, page, zoom }: { doc: number; page: number; zoom: number }) {
  const { open, hits, current, doc: searched } = useSearch();
  if (!open || searched !== doc) return null;
  return (
    <>
      {hits.map((h, i) =>
        h.page !== page
          ? null
          : h.rects.map((r, j) => (
              <div
                // biome-ignore lint/suspicious/noArrayIndexKey: matches and their line pieces keep their order
                key={`${i}-${j}`}
                data-hit-current={i === current ? "" : undefined}
                className="pointer-events-none absolute z-30 rounded-[1px] mix-blend-multiply"
                style={{
                  left: r[0] * zoom - 1,
                  top: r[1] * zoom - 1,
                  width: (r[2] - r[0]) * zoom + 2,
                  height: (r[3] - r[1]) * zoom + 2,
                  background: i === current ? "rgb(255 140 0 / 0.65)" : "rgb(255 225 0 / 0.5)",
                }}
              />
            )),
      )}
    </>
  );
}
