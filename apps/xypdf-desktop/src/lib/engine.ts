import { invoke } from "@tauri-apps/api/core";
import { lang } from "./i18n";

/** One part of a tool result, as the Rust side sends it. */
type Part = { type: "json"; value: unknown } | { type: "png"; width: number; height: number };

/** Runs an engine tool (see `xypdf-cli tools`) and returns its JSON result. */
export async function tool<T = Record<string, unknown>>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const parts = await invoke<Part[]>("tool", { name, args });
  const json = parts.find((p): p is Extract<Part, { type: "json" }> => p.type === "json");
  return (json?.value ?? {}) as T;
}

export type DocSummary = {
  doc: number;
  name: string;
  path: string | null;
  pages: number;
  dirty: boolean;
  editable: boolean;
  encrypted: boolean;
  undo: boolean;
  redo: boolean;
};

export type PageInfo = { page: number; label: string | null; width: number; height: number; rotation: number };

export type DocInfo = {
  document: DocSummary;
  title: string | null;
  author: string | null;
  pages: PageInfo[];
};

export async function openDocument(path: string, password?: string): Promise<DocInfo> {
  const opened = await tool<DocSummary>("doc_open", password ? { path, password } : { path });
  return tool<DocInfo>("doc_info", { doc: opened.doc });
}

export function closeDocument(doc: number, discardChanges = false): Promise<unknown> {
  return tool("doc_close", { doc, discard_changes: discardChanges });
}

/** A rendered page, ready for a canvas. */
export type Raster = { width: number; height: number; data: ImageData };

/** Renders page `page` (1-based) at `scale` device pixels per PDF point. */
export async function renderPage(doc: number, page: number, scale: number, options: { tile?: [number, number, number, number]; preview?: boolean } = {}): Promise<Raster> {
  const buffer = await invoke<ArrayBuffer>("render_page", { doc, page, scale, tile: options.tile ?? null, preview: options.preview ?? false });
  const view = new DataView(buffer);
  const width = view.getUint32(0, true);
  const height = view.getUint32(4, true);
  const pixels = new Uint8ClampedArray(buffer, 8, width * height * 4);
  return { width, height, data: new ImageData(pixels, width, height) };
}

export function startupFiles(): Promise<string[]> {
  return invoke<string[]>("startup_files");
}

/** The engine's frequent messages in German; others keep their English text. */
const GERMAN: [RegExp, string | ((...m: string[]) => string)][] = [
  [/^the document's security settings don't allow (.+?); open it with the owner password to make this change$/i, (_, what) => `Der Ersteller dieses PDFs hat das nicht erlaubt (${what}). Mit dem Rechte-Passwort lässt sich die Einschränkung aufheben.`],
  [/its security settings don't allow copying pages/i, "Der Ersteller dieses PDFs hat das Kopieren von Seiten nicht erlaubt."],
  [/^the document is protected by a password$/i, "Das Dokument ist mit einem Passwort geschützt."],
  [/^the password is incorrect$/i, "Das Passwort ist falsch."],
  [/^the document can't be read$/i, "Das Dokument kann nicht gelesen werden. Es ist vermutlich beschädigt."],
  [/^this document can't be edited: (.+)$/i, (_, why) => `Dieses Dokument kann nicht bearbeitet werden: ${why}`],
  [/^page (\d+) is out of range: the document has (\d+) pages$/i, (_, p, n) => `Seite ${p} gibt es nicht, das Dokument hat ${n} Seiten.`],
  [/has unsaved changes/i, "Das Dokument hat ungespeicherte Änderungen."],
  [/^passwords can't be empty/i, "Ein Passwort darf nicht leer sein."],
  [/the open password and the permissions password must be different/i, "Das Passwort zum Öffnen und das Rechte-Passwort müssen sich unterscheiden."],
  [/needs Microsoft Office or LibreOffice, which isn't installed/i, "Für Word-, Excel- und PowerPoint-Dateien wird Microsoft Office oder LibreOffice benötigt (LibreOffice gibt es kostenlos auf libreoffice.org)."],
  [/^(.+): this file type can't be converted/i, (_, n) => `${n}: Dieser Dateityp kann nicht umgewandelt werden. Möglich sind PDF, Bilder, Textdateien und Word, Excel oder PowerPoint.`],
  [/Microsoft (\w+) couldn't open it; the file may be damaged or password-protected/i, (_, app) => `Microsoft ${app} konnte die Datei nicht öffnen. Sie ist vermutlich beschädigt oder mit einem Passwort geschützt.`],
  [/(\w+) took longer than (\d+) seconds and was stopped/i, (_, app, s) => `${app} hat länger als ${s} Sekunden gebraucht und wurde abgebrochen.`],
  [/the paragraph can't be rewritten/i, "Dieser Absatz kann nicht umgeschrieben werden."],
  [/no text is set in the chosen styles/i, "In den gewählten Formaten ist kein Text gesetzt."],
  [/^(.+) not found/i, (_, p) => `${p} wurde nicht gefunden.`],
  [/Access is denied|os error 5\b/i, "Zugriff verweigert. Die Datei ist vielleicht in einem anderen Programm geöffnet oder schreibgeschützt."],
  [/The process cannot access the file because it is being used by another process|os error 32\b/i, "Die Datei wird gerade von einem anderen Programm verwendet. Schließe sie dort und versuche es erneut."],
  [/No such file or directory|os error 2\b|os error 3\b/i, "Die Datei oder der Ordner wurde nicht gefunden."],
  [/There is not enough space on the disk|os error 112\b/i, "Auf dem Datenträger ist nicht genug Platz."],
];

/** The engine's error text without the tool-call framing; in the German interface, in German where we know the message. */
export function errorText(error: unknown): string {
  const text = String(error).replace(/^Error:\s*/, "");
  if (lang() !== "de") return text;
  for (const [re, german] of GERMAN) {
    const m = re.exec(text);
    if (m) return typeof german === "string" ? german : german(...(m as unknown as string[]));
  }
  return text;
}
