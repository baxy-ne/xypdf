import { invoke } from "@tauri-apps/api/core";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { FileSearch, FolderOpen, Play, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ARG_LABELS, CATALOG } from "@/lib/catalog";
import { errorText, tool } from "@/lib/engine";
import { t } from "@/lib/i18n";
import { displayPath, type OpenDoc, useDocs } from "@/lib/store";
import { Button, cn, IconButton } from "./ui";

type Schema = { type?: string | string[]; enum?: unknown[]; items?: Schema; description?: string; minimum?: number; maximum?: number; properties?: Record<string, Schema>; required?: string[] };
type ToolInfo = { name: string; title: string; description: string; readOnly: boolean; destructive: boolean; schema: Schema };

let toolsPromise: Promise<ToolInfo[]> | null = null;
const loadTools = () => (toolsPromise ??= invoke<ToolInfo[]>("tools"));

const typeOf = (s: Schema): string => (Array.isArray(s.type) ? (s.type.find((x) => x !== "null") ?? "string") : (s.type ?? (s.enum ? "string" : "object")));
const FILE_IN = new Set(["path", "image", "file", "input", "source", "data_path"]);
const FILE_OUT = new Set(["out", "output", "save_as"]);
const FOLDER = new Set(["out_dir", "folder", "dir", "directory"]);

/** Every engine tool, grouped, with a form made from its argument schema. */
export function AllTools({ doc, onClose }: { doc: OpenDoc | undefined; onClose: () => void }) {
  const [tools, setTools] = useState<Map<string, ToolInfo>>(new Map());
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    void loadTools().then((list) => setTools(new Map(list.map((x) => [x.name, x]))));
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !selected && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, selected]);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CATALOG.map((g) => ({
      group: g.group,
      tools: g.tools.filter((x) => tools.has(x.name) && (!q || x.title.toLowerCase().includes(q) || x.name.includes(q) || g.group.toLowerCase().includes(q))),
    })).filter((g) => g.tools.length);
  }, [query, tools]);
  const current = selected ? tools.get(selected) : undefined;
  const title = CATALOG.flatMap((g) => g.tools).find((x) => x.name === selected)?.title ?? selected ?? "";

  return (
    <div role="dialog" aria-modal="true" aria-label={t("Alle Werkzeuge")} className="fixed inset-0 z-40 flex bg-black/30 p-6" onMouseDown={onClose}>
      <div className="mx-auto flex h-full w-full max-w-6xl overflow-hidden rounded-xl border border-line bg-surface shadow-2xl" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex w-[360px] shrink-0 flex-col border-r border-line bg-panel">
          <div className="flex items-center gap-2 border-b border-line p-3">
            <Search size={16} className="text-muted" />
            <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Werkzeug suchen")} className="h-8 flex-1 rounded border border-line bg-surface px-2 text-sm outline-none focus:border-brand" />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {groups.map((g) => (
              <div key={g.group} className="mb-3">
                <div className="px-2 py-1 text-xs font-semibold tracking-wide text-muted uppercase">{g.group}</div>
                {g.tools.map((item) => (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => setSelected(item.name)}
                    className={cn("block w-full rounded-md px-2 py-1.5 text-left text-sm", selected === item.name ? "bg-brand-soft font-medium text-brand" : "hover:bg-black/5 dark:hover:bg-white/5")}
                  >
                    {item.title}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-12 items-center justify-between border-b border-line px-4">
            <h2 className="truncate text-base font-semibold">{current ? title : t("Alle Werkzeuge")}</h2>
            <IconButton label={t("Schließen")} onClick={onClose}>
              <X size={18} />
            </IconButton>
          </div>
          {current ? (
            <ToolForm key={current.name} tool={current} doc={doc} />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-10 text-center text-muted">
              <FileSearch size={40} strokeWidth={1.4} />
              <p className="max-w-md text-sm">
                {doc
                  ? t("Wähle links ein Werkzeug. Es wirkt auf das aktuell geöffnete Dokument („{name}“). Werkzeuge für mehrere Dateien fragen die Dateien selbst ab.", { name: doc.name })
                  : t("Wähle links ein Werkzeug. Es wirkt auf das aktuell geöffnete Dokument. Werkzeuge für mehrere Dateien fragen die Dateien selbst ab.")}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ToolForm({ tool: info, doc }: { tool: ToolInfo; doc: OpenDoc | undefined }) {
  const { edit, task, open } = useDocs();
  const props = info.schema.properties ?? {};
  const required = new Set(info.schema.required ?? []);
  const needsDoc = "doc" in props;
  const [values, setValues] = useState<Record<string, string | boolean | string[]>>(() => {
    const v: Record<string, string | boolean | string[]> = {};
    if ("page" in props && doc) v.page = String(doc.page);
    if ("pages" in props && doc && required.has("pages")) v.pages = String(doc.page);
    return v;
  });
  const [result, setResult] = useState<unknown>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const set = (k: string, v: string | boolean | string[]) => setValues((s) => ({ ...s, [k]: v }));

  const build = (): Record<string, unknown> => {
    const args: Record<string, unknown> = {};
    for (const [k, s] of Object.entries(props)) {
      if (k === "doc") continue;
      const raw = values[k];
      if (raw === undefined || raw === "" || (Array.isArray(raw) && !raw.length)) {
        if (required.has(k) && typeOf(s) === "boolean") args[k] = false;
        continue;
      }
      const type = typeOf(s);
      if (type === "boolean") args[k] = Boolean(raw);
      else if (type === "integer" || type === "number") args[k] = Number(raw);
      else if (type === "array" && Array.isArray(raw)) args[k] = raw;
      else if (type === "array") {
        const it = s.items ? typeOf(s.items) : "string";
        const text = String(raw).trim();
        if (text.startsWith("[")) args[k] = JSON.parse(text);
        else if (it === "integer" && k.includes("page")) args[k] = parsePages(text);
        else if (it === "integer" || it === "number") args[k] = text.split(/[\s,;]+/).filter(Boolean).map(Number);
        else args[k] = text.split(/\n|,\s*/).map((x) => x.trim()).filter(Boolean);
      } else if (type === "object") args[k] = JSON.parse(String(raw));
      else args[k] = raw;
    }
    if (needsDoc && doc) args.doc = doc.id;
    return args;
  };

  const run = async () => {
    setError(null);
    setResult(null);
    let args: Record<string, unknown>;
    try {
      args = build();
    } catch (e) {
      setError(t("Eingabe ungültig: {error}", { error: errorText(e) }));
      return;
    }
    setRunning(true);
    try {
      const out = needsDoc && doc && !info.readOnly ? await edit(doc.id, info.name, args) : await task(() => tool(info.name, args));
      if (out !== null) setResult(out);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setRunning(false);
    }
  };

  const missingDoc = needsDoc && required.has("doc") && !doc;
  const pdfs = result ? findPdfPaths(result) : [];
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <details className="mb-4 text-sm text-muted">
          <summary className="cursor-pointer select-none">{t("Beschreibung")}</summary>
          <p className="mt-2 whitespace-pre-wrap">{info.description}</p>
        </details>
        {missingDoc && <p className="mb-3 rounded-md bg-brand-soft px-3 py-2 text-sm text-brand">{t("Öffne zuerst ein Dokument, auf das dieses Werkzeug wirken soll.")}</p>}
        <div className="grid grid-cols-[minmax(140px,auto)_1fr] items-start gap-x-4 gap-y-3">
          {Object.entries(props)
            .filter(([k]) => k !== "doc")
            .map(([k, s]) => (
              <Field key={k} name={k} schema={s} required={required.has(k)} value={values[k]} onChange={(v) => set(k, v)} />
            ))}
        </div>
        {error && <p className="mt-4 rounded-md bg-[color-mix(in_srgb,var(--color-danger)_10%,var(--color-surface))] px-3 py-2 text-sm text-danger">{error}</p>}
        {result !== null && (
          <div className="mt-4">
            <div className="mb-1 text-sm font-semibold">{t("Ergebnis")}</div>
            {pdfs.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-2">
                {pdfs.slice(0, 20).map((p) => (
                  <Button key={p} onClick={() => void open([displayPath(p)])}>
                    <FolderOpen size={14} /> {t("{name} öffnen", { name: displayPath(p).split(/[\\/]/).pop() ?? p })}
                  </Button>
                ))}
              </div>
            )}
            <pre className="max-h-80 overflow-auto rounded-md border border-line bg-panel p-3 text-xs select-text">{JSON.stringify(result, null, 2)}</pre>
          </div>
        )}
      </div>
      <div className="flex justify-end gap-2 border-t border-line bg-panel px-5 py-3">
        <Button variant="primary" disabled={running || missingDoc} onClick={() => void run()}>
          <Play size={15} /> {info.readOnly ? t("Anzeigen") : t("Ausführen")}
        </Button>
      </div>
    </div>
  );
}

function Field({ name, schema, required, value, onChange }: { name: string; schema: Schema; required: boolean; value: string | boolean | string[] | undefined; onChange: (v: string | boolean | string[]) => void }) {
  const type = typeOf(schema);
  const label = ARG_LABELS[name] ?? name.replaceAll("_", " ");
  const input = "h-8 w-full rounded border border-line bg-surface px-2 text-sm outline-none focus:border-brand";
  let control: React.ReactNode;
  const pick = async (kind: "in" | "out" | "folder" | "many") => {
    if (kind === "out") {
      const p = await saveDialog({});
      if (p) onChange(p);
    } else {
      const p = await openDialog({ directory: kind === "folder", multiple: kind === "many" });
      if (Array.isArray(p)) onChange([...(Array.isArray(value) ? value : []), ...p]);
      else if (p) onChange(p);
    }
  };
  if (type === "boolean") control = <input type="checkbox" className="mt-2 h-4 w-4 accent-brand" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />;
  else if (schema.enum) {
    control = (
      <select className={input} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)}>
        <option value="">{required ? t("– bitte wählen –") : t("– Standard –")}</option>
        {schema.enum.map((o) => (
          <option key={String(o)} value={String(o)}>
            {String(o)}
          </option>
        ))}
      </select>
    );
  } else if (type === "array" && schema.items && typeOf(schema.items) === "string" && (name === "paths" || name === "files")) {
    const list = Array.isArray(value) ? value : [];
    control = (
      <div className="flex flex-col gap-1">
        {list.map((p, i) => (
          <div key={`${p}-${i}`} className="flex items-center gap-1 text-sm">
            <span className="min-w-0 flex-1 truncate rounded border border-line bg-panel px-2 py-1">{p}</span>
            <IconButton label={t("Entfernen")} className="h-7 w-7" onClick={() => onChange(list.filter((_, j) => j !== i))}>
              <X size={14} />
            </IconButton>
          </div>
        ))}
        <Button className="h-8 self-start" onClick={() => void pick("many")}>
          <FolderOpen size={14} /> {t("Dateien hinzufügen")}
        </Button>
      </div>
    );
  } else if (type === "string" && (FILE_IN.has(name) || FILE_OUT.has(name) || FOLDER.has(name))) {
    control = (
      <div className="flex gap-1">
        <input className={input} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />
        <Button className="h-8 shrink-0" onClick={() => void pick(FILE_OUT.has(name) ? "out" : FOLDER.has(name) ? "folder" : "in")}>
          <FolderOpen size={14} /> {t("Wählen")}
        </Button>
      </div>
    );
  } else if (type === "object" || (type === "array" && schema.items && typeOf(schema.items) === "object")) {
    control = <textarea className={cn(input, "h-20 py-1 font-mono text-xs")} placeholder="JSON" value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />;
  } else {
    const hint = type === "array" ? (name.includes("page") ? t("z. B. 1-3, 7") : t("Werte mit Komma getrennt")) : undefined;
    control = (
      <input
        className={input}
        type={type === "integer" || type === "number" ? "number" : "text"}
        min={schema.minimum}
        max={schema.maximum}
        step={type === "number" ? "any" : undefined}
        placeholder={hint}
        value={String(value ?? "")}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }
  return (
    <>
      <label className="pt-1.5 text-sm" title={schema.description}>
        {label}
        {required && <span className="text-danger"> *</span>}
        {schema.description && <span className="block text-xs text-muted">{schema.description.length > 90 ? `${schema.description.slice(0, 90)}…` : schema.description}</span>}
      </label>
      <div>{control}</div>
    </>
  );
}

/** "1-3, 7" → [1, 2, 3, 7]. */
function parsePages(text: string): number[] {
  const out: number[] = [];
  for (const part of text.split(/[,;\s]+/).filter(Boolean)) {
    const [a, b] = part.split(/[-–]/).map(Number);
    if (a === undefined || Number.isNaN(a)) continue;
    if (b === undefined || Number.isNaN(b)) out.push(a);
    else for (let p = Math.min(a, b); p <= Math.max(a, b) && out.length < 100000; p++) out.push(p);
  }
  return out;
}

/** PDF paths anywhere in a tool result, to offer opening them. */
function findPdfPaths(v: unknown, out: string[] = []): string[] {
  if (typeof v === "string") {
    if (/\.pdf$/i.test(v) && /[\\/]/.test(v) && !out.includes(v)) out.push(v);
  } else if (Array.isArray(v)) for (const x of v) findPdfPaths(x, out);
  else if (v && typeof v === "object") for (const x of Object.values(v)) findPdfPaths(x, out);
  return out;
}
