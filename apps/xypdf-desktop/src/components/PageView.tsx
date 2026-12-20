import { type ReactNode, useEffect, useRef, useState } from "react";
import { errorText, renderPage } from "@/lib/engine";
import { t } from "@/lib/i18n";
import { schedule } from "@/lib/renderQueue";
import { cn } from "./ui";

/** Pixels of the whole-page picture at most (about 6000 × 4000); deeper zoom adds a tile for the view. */
const MAX_PIXELS = 24_000_000;

type Props = {
  doc: number;
  page: number;
  /** Page size in PDF points, as displayed (after rotation). */
  width: number;
  height: number;
  /** CSS pixels per point. */
  zoom: number;
  /** The document's revision: a new one draws the page again, keeping the old picture until then. */
  revision?: number;
  /** The scroll container, for visibility. */
  root: HTMLElement | null;
  /** Thumbnails: the renderer's faster low-detail mode. */
  preview?: boolean;
  className?: string;
  onVisible?: (page: number, ratio: number) => void;
  /** Interactive layers over the page (form fields, Fill & Sign, editing), in CSS pixels = points × zoom.
   *  A function gets whether the page is near the view, to load its data only then. */
  children?: ReactNode | ((near: boolean) => ReactNode);
};

/**
 * One page: a placeholder of the right size that renders its picture when it comes near the
 * view, at exactly one canvas pixel per device pixel, and lets it go again far out of view.
 */
export function PageView({ doc, page, width, height, zoom, revision = 0, root, className, onVisible, children, preview = false }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(false);
  const [inView, setInView] = useState(false);
  const [rendered, setRendered] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cssWidth = Math.max(1, Math.round(width * zoom));
  const cssHeight = Math.max(1, Math.round(height * zoom));
  const dpr = window.devicePixelRatio || 1;
  // The whole page is drawn at most at MAX_PIXELS; deeper in, a sharp tile covers what is in view.
  const fullScale = zoom * dpr;
  const scale = Math.min(fullScale, Math.sqrt(MAX_PIXELS / Math.max(1, width * height)));
  const deep = fullScale > scale * 1.05;
  const detail = useRef<HTMLCanvasElement>(null);
  const [detailBox, setDetailBox] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const want = `${scale}|${revision}`;

  // Near the view (two screens around it): keep a picture. In view: report how much shows.
  useEffect(() => {
    const el = box.current;
    if (!el || !root) return;
    const nearObserver = new IntersectionObserver(([e]) => setNear(Boolean(e?.isIntersecting)), { root, rootMargin: "200% 0px" });
    const viewObserver = new IntersectionObserver(
      ([e]) => {
        setInView(Boolean(e?.isIntersecting));
        onVisible?.(page, e?.isIntersecting ? e.intersectionRatio : 0);
      },
      { root, threshold: [0, 0.25, 0.5, 0.75, 1] },
    );
    nearObserver.observe(el);
    viewObserver.observe(el);
    return () => {
      nearObserver.disconnect();
      viewObserver.disconnect();
    };
  }, [root, page, onVisible]);

  useEffect(() => {
    if (!near) {
      setRendered(null);
      const c = canvas.current;
      if (c) {
        c.width = 0;
        c.height = 0;
      }
      return;
    }
    if (rendered === want) return;
    let alive = true;
    let cancel = () => {};
    // A short pause lets a zoom gesture settle before the engine renders.
    const timer = window.setTimeout(() => {
      cancel = schedule(async () => {
        if (!alive) return;
        try {
          const raster = await renderPage(doc, page, scale, { preview });
          const c = canvas.current;
          if (!alive || !c) return;
          c.width = raster.width;
          c.height = raster.height;
          c.getContext("2d")?.putImageData(raster.data, 0, 0);
          setRendered(want);
          setError(null);
        } catch (e) {
          if (alive) setError(errorText(e));
        }
      }, inView);
    }, rendered === null || rendered.startsWith(`${scale}|`) ? 0 : 120);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      cancel();
    };
  }, [near, inView, scale, want, doc, page, rendered]);

  // Deep zoom: render the part of the page in view (and a margin) at full sharpness, again
  // after scrolling settles.
  useEffect(() => {
    if (!deep || !inView || !root) {
      setDetailBox(null);
      return;
    }
    let alive = true;
    let cancel = () => {};
    let timer = 0;
    const update = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const el = box.current;
        if (!el || !alive) return;
        const p = el.getBoundingClientRect();
        const r = root.getBoundingClientRect();
        const margin = 0.25;
        const left = Math.max(0, r.left - p.left - r.width * margin);
        const top = Math.max(0, r.top - p.top - r.height * margin);
        const right = Math.min(p.width, r.right - p.left + r.width * margin);
        const bottom = Math.min(p.height, r.bottom - p.top + r.height * margin);
        if (right <= left || bottom <= top) return;
        const tile: [number, number, number, number] = [
          Math.floor(left * dpr),
          Math.floor(top * dpr),
          Math.max(1, Math.ceil((right - left) * dpr)),
          Math.max(1, Math.ceil((bottom - top) * dpr)),
        ];
        cancel();
        cancel = schedule(async () => {
          const raster = await renderPage(doc, page, fullScale, { tile });
          if (!alive) return;
          setDetailBox({ left: tile[0] / dpr, top: tile[1] / dpr, width: raster.width / dpr, height: raster.height / dpr });
          requestAnimationFrame(() => {
            const c = detail.current;
            if (!c || !alive) return;
            c.width = raster.width;
            c.height = raster.height;
            c.getContext("2d")?.putImageData(raster.data, 0, 0);
          });
        }, true);
      }, 150);
    };
    update();
    root.addEventListener("scroll", update, { passive: true });
    return () => {
      alive = false;
      window.clearTimeout(timer);
      cancel();
      root.removeEventListener("scroll", update);
    };
  }, [deep, inView, root, doc, page, fullScale, dpr, revision]);

  return (
    <div
      ref={box}
      data-page={page}
      className={cn("relative shrink-0 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.18),0_4px_14px_rgba(0,0,0,0.08)]", className)}
      style={{ width: cssWidth, height: cssHeight }}
    >
      {/* Drawn at device pixels, shown at CSS pixels: no scaling, no blur. */}
      <canvas ref={canvas} className="page absolute inset-0 h-full w-full" />
      {deep && detailBox && (
        <canvas
          ref={detail}
          className="page pointer-events-none absolute"
          style={{ left: detailBox.left, top: detailBox.top, width: detailBox.width, height: detailBox.height }}
        />
      )}
      {typeof children === "function" ? children(near) : children}
      {error && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-danger">
          {t("Seite {page} konnte nicht dargestellt werden: {error}", { page, error })}
        </div>
      )}
    </div>
  );
}
