import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { Eraser, ImageUp, PenLine, Type } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { t } from "@/lib/i18n";
import { keepDrawing, type MarkKind, type SavedMark, saveMark } from "@/lib/signature";
import { Modal } from "./Modal";
import { Button, cn } from "./ui";

type Way = "draw" | "type" | "image";

/** Create the signature (or initials): drawn, typed or from a picture. Saved for next time. */
export function SignatureDialog({ kind, onDone, onClose }: { kind: MarkKind; onDone: (mark: SavedMark) => void; onClose: () => void }) {
  const [way, setWay] = useState<Way>("draw");
  const [text, setText] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [scan, setScan] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const title = kind === "signature" ? t("Unterschrift erstellen") : t("Initialen erstellen");

  // Drawing with mouse, pen or finger.
  useEffect(() => {
    const c = canvas.current;
    if (way !== "draw" || !c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const ratio = window.devicePixelRatio || 1;
    c.width = c.clientWidth * ratio;
    c.height = c.clientHeight * ratio;
    ctx.scale(ratio, ratio);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0b1f4d";
    let last: { x: number; y: number } | null = null;
    const point = (e: PointerEvent) => {
      const r = c.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const down = (e: PointerEvent) => {
      c.setPointerCapture(e.pointerId);
      last = point(e);
    };
    const move = (e: PointerEvent) => {
      if (!last) return;
      const p = point(e);
      ctx.lineWidth = e.pointerType === "pen" ? 1 + 2.5 * (e.pressure || 0.5) : 2.4;
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      last = p;
      setDrawn(true);
    };
    const up = () => {
      last = null;
    };
    c.addEventListener("pointerdown", down);
    c.addEventListener("pointermove", move);
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", up);
    return () => {
      c.removeEventListener("pointerdown", down);
      c.removeEventListener("pointermove", move);
      c.removeEventListener("pointerup", up);
      c.removeEventListener("pointercancel", up);
    };
  }, [way]);

  const clear = () => {
    const c = canvas.current;
    c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
    setDrawn(false);
  };

  /** The drawing cropped to its ink, as PNG bytes (transparent background). */
  const drawingPng = async (): Promise<Uint8Array | null> => {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return null;
    const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
    let [x0, y0, x1, y1] = [width, height, -1, -1];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if ((data[(y * width + x) * 4 + 3] ?? 0) > 0) {
          x0 = Math.min(x0, x);
          y0 = Math.min(y0, y);
          x1 = Math.max(x1, x);
          y1 = Math.max(y1, y);
        }
      }
    }
    if (x1 < 0) return null;
    const pad = 6;
    const out = document.createElement("canvas");
    out.width = x1 - x0 + 1 + 2 * pad;
    out.height = y1 - y0 + 1 + 2 * pad;
    out.getContext("2d")?.drawImage(c, x0, y0, x1 - x0 + 1, y1 - y0 + 1, pad, pad, x1 - x0 + 1, y1 - y0 + 1);
    const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, "image/png"));
    return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
  };

  const pickImage = async () => {
    const picked = await openDialog({ multiple: false, filters: [{ name: t("Bilder"), extensions: ["png", "jpg", "jpeg"] }] });
    if (typeof picked === "string") setImage(picked);
  };

  const done = async () => {
    setError(null);
    try {
      let mark: SavedMark;
      if (way === "type") mark = { kind: "text", text: text.trim() };
      else if (way === "image" && image) mark = { kind: "image", path: image, scan };
      else {
        const png = await drawingPng();
        if (!png) return;
        mark = { kind: "image", path: await keepDrawing(kind, png), scan: false };
      }
      saveMark(kind, mark);
      onDone(mark);
    } catch (e) {
      setError(String(e));
    }
  };

  const ready = way === "draw" ? drawn : way === "type" ? text.trim().length > 0 : image !== null;
  const tab = (value: Way, label: string, Icon: typeof PenLine) => (
    <button
      type="button"
      onClick={() => setWay(value)}
      className={cn("flex flex-1 items-center justify-center gap-2 rounded-md py-2 text-sm", way === value ? "bg-surface font-medium shadow" : "text-muted hover:text-ink")}
    >
      <Icon size={15} /> {label}
    </button>
  );

  return (
    <Modal
      title={title}
      wide
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t("Abbrechen")}</Button>
          <Button variant="primary" disabled={!ready} onClick={() => void done()}>
            {t("Übernehmen")}
          </Button>
        </>
      }
    >
      <div className="mb-4 flex gap-1 rounded-lg bg-panel p-1">
        {tab("draw", t("Zeichnen"), PenLine)}
        {tab("type", t("Tippen"), Type)}
        {tab("image", t("Bild"), ImageUp)}
      </div>
      {way === "draw" && (
        <div>
          <canvas ref={canvas} className="h-44 w-full touch-none rounded-lg border border-line bg-white" style={{ cursor: "crosshair" }} />
          <div className="mt-2 flex items-center justify-between text-xs text-muted">
            <span>{t("Mit Maus, Stift oder Finger im Feld unterschreiben.")}</span>
            <Button variant="ghost" className="h-7" onClick={clear}>
              <Eraser size={14} /> {t("Löschen")}
            </Button>
          </div>
        </div>
      )}
      {way === "type" && (
        <div className="flex flex-col gap-3">
          <input
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={kind === "signature" ? t("Vor- und Nachname") : t("Initialen")}
            className="h-10 rounded-md border border-line bg-surface px-3 outline-none focus:border-brand"
          />
          <div className="flex h-28 items-center justify-center rounded-lg border border-line bg-white text-4xl text-[#0b1f4d]" style={{ fontFamily: '"Segoe Script", "Dancing Script", cursive' }}>
            {text || " "}
          </div>
        </div>
      )}
      {way === "image" && (
        <div className="flex flex-col gap-3 text-sm">
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate rounded-md border border-line bg-panel px-3 py-2">{image ?? t("Kein Bild gewählt")}</span>
            <Button onClick={() => void pickImage()}>
              <ImageUp size={15} /> {t("Bild wählen")}
            </Button>
          </div>
          <label className="flex cursor-pointer items-start gap-2">
            <input type="checkbox" className="mt-0.5 accent-brand" checked={scan} onChange={(e) => setScan(e.target.checked)} />
            <span>
              {t("Foto einer Unterschrift auf Papier")}
              <span className="block text-xs text-muted">{t("Papier, Schatten und Linien werden entfernt, nur die Tinte bleibt.")}</span>
            </span>
          </label>
        </div>
      )}
      {error && <p className="mt-3 text-sm text-danger">{error}</p>}
      <p className="mt-4 text-xs text-muted">
        {kind === "signature"
          ? t("Die Unterschrift wird auf diesem Gerät gespeichert und beim nächsten Mal wiederverwendet.")
          : t("Die Initialen werden auf diesem Gerät gespeichert und beim nächsten Mal wiederverwendet.")}
      </p>
    </Modal>
  );
}
