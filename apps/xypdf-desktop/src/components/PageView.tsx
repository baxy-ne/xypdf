import { type ReactNode, useEffect, useRef, useState } from "react";
import { errorText, renderPage } from "@/lib/engine";
import { schedule } from "@/lib/renderQueue";
import { cn } from "./ui";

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
export function PageView({ doc, page, width, height, zoom, revision = 0, root, className, onVisible, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(false);
  const [inView, setInView] = useState(false);
  const [rendered, setRendered] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cssWidth = Math.max(1, Math.round(width * zoom));
  const cssHeight = Math.max(1, Math.round(height * zoom));
  const dpr = window.devicePixelRatio || 1;
  const scale = zoom * dpr;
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
          const raster = await renderPage(doc, page, scale);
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

  return (
    <div
      ref={box}
      data-page={page}
      className={cn("relative shrink-0 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.18),0_4px_14px_rgba(0,0,0,0.08)]", className)}
      style={{ width: cssWidth, height: cssHeight }}
    >
      {/* Drawn at device pixels, shown at CSS pixels: no scaling, no blur. */}
      <canvas ref={canvas} className="page absolute inset-0 h-full w-full" />
      {typeof children === "function" ? children(near) : children}
      {error && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-danger">
          Seite {page} konnte nicht dargestellt werden: {error}
        </div>
      )}
    </div>
  );
}
