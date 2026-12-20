import { invoke } from "@tauri-apps/api/core";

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
export async function renderPage(doc: number, page: number, scale: number): Promise<Raster> {
  const buffer = await invoke<ArrayBuffer>("render_page", { doc, page, scale });
  const view = new DataView(buffer);
  const width = view.getUint32(0, true);
  const height = view.getUint32(4, true);
  const pixels = new Uint8ClampedArray(buffer, 8, width * height * 4);
  return { width, height, data: new ImageData(pixels, width, height) };
}

export function startupFiles(): Promise<string[]> {
  return invoke<string[]>("startup_files");
}

/** The engine's error text without the tool-call framing. */
export function errorText(error: unknown): string {
  return String(error).replace(/^Error:\s*/, "");
}
