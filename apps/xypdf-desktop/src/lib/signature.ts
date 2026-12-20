import { invoke } from "@tauri-apps/api/core";

/** A saved signature or initials: typed text, or an image file (a photo of paper with `scan`). */
export type SavedMark = { kind: "text"; text: string } | { kind: "image"; path: string; scan: boolean };

export type MarkKind = "signature" | "initials";

const key = (kind: MarkKind) => `xypdf.${kind}`;

export function savedMark(kind: MarkKind): SavedMark | null {
  try {
    const v = JSON.parse(localStorage.getItem(key(kind)) ?? "null");
    if (v?.kind === "text" && typeof v.text === "string") return v;
    if (v?.kind === "image" && typeof v.path === "string") return { kind: "image", path: v.path, scan: Boolean(v.scan) };
  } catch {
    // A damaged entry is no saved mark.
  }
  return null;
}

export function saveMark(kind: MarkKind, mark: SavedMark) {
  localStorage.setItem(key(kind), JSON.stringify(mark));
}

export async function forgetMark(kind: MarkKind) {
  localStorage.removeItem(key(kind));
  await invoke("saved_file_delete", { name: `${kind}.png` }).catch(() => {});
}

/** Keeps a drawn PNG in the app's data folder and returns its path. */
export async function keepDrawing(kind: MarkKind, png: Uint8Array): Promise<string> {
  return invoke<string>("saved_file_write", { name: `${kind}.png`, bytes: Array.from(png) });
}

/** fill_sign_add arguments for placing a saved mark. */
export function markArgs(mark: SavedMark): Record<string, unknown> {
  return mark.kind === "text" ? { text: mark.text } : { path: mark.path, ...(mark.scan ? { scan: true } : {}) };
}
