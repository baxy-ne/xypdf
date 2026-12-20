import { useEffect, useState } from "react";
import { tool } from "./engine";

/**
 * The result of a read-only engine tool for a document, read again whenever the document
 * changes (`revision`). `null` while loading or when `enabled` is false.
 */
/** The result of a read-only tool, reloaded when `revision` changes. `doc` 0 calls a tool that takes
 *  no document (printers, ocr_status, sign_windows_ids): they refuse a `doc` argument. */
export function useToolData<T>(doc: number, revision: number, name: string, args: Record<string, unknown>, enabled = true): T | null {
  const [data, setData] = useState<T | null>(null);
  const key = JSON.stringify(args);
  useEffect(() => {
    if (!enabled) {
      setData(null);
      return;
    }
    let alive = true;
    tool<T>(name, doc ? { doc, ...JSON.parse(key) } : JSON.parse(key))
      .then((d) => alive && setData(d))
      .catch(() => alive && setData(null));
    return () => {
      alive = false;
    };
  }, [doc, revision, name, key, enabled]);
  return data;
}

export type Rect = [number, number, number, number];

export type FieldOption = string | { label: string; value: string };

export type FormField = {
  name: string;
  type: "text" | "checkbox" | "radio" | "combo" | "list" | "button" | "signature";
  value: unknown;
  page: number | null;
  rect: Rect | null;
  widgets?: { widget: number; page: number; rect: Rect; rotation: number }[];
  read_only: boolean;
  required: boolean;
  tooltip?: string;
  multiline?: boolean;
  options?: FieldOption[];
  export_values?: (string | null)[];
  on_widgets?: number[];
  editable?: boolean;
  multi_select?: boolean;
  selected?: number[];
  display?: string | null;
};

export type Paragraph = { paragraph: number; text: string; editor_text: string; rect: Rect; font: string; size: number; clipping?: boolean };

export type PageObject = { kind: "text" | "image" | "added"; index: number; rect: Rect; text?: string; type?: string };

export type AddedItem = { page: number; index: number; rect: Rect; text?: string; type?: string; size?: number; font?: string; bold?: boolean; italic?: boolean };
