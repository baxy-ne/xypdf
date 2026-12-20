import { Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { FormField, Rect } from "@/lib/pageData";
import { t, tc } from "@/lib/i18n";
import { type OpenDoc, useDocs } from "@/lib/store";
import { openContextMenu } from "./ContextMenu";
import { Button, cn } from "./ui";

const TYPE_NAMES: Record<string, string> = {
  text: tc("form", "Textfeld"),
  checkbox: t("Kontrollkästchen"),
  radio: t("Optionsfeld"),
  combo: t("Auswahlliste"),
  list: t("Listenfeld"),
  button: t("Schaltfläche"),
  signature: t("Unterschriftsfeld"),
};

/** In Prepare Form: every field outlined with its name; a click selects it for the properties panel. */
export function FieldOutlines({ widgets, zoom, selected, onSelect, doc }: { widgets: { field: FormField; widget: number; rect: Rect }[]; zoom: number; selected: string | null; onSelect: (name: string) => void; doc: number }) {
  const edit = useDocs((s) => s.edit);
  return (
    <>
      {widgets.map(({ field, widget, rect }) => (
        <div
          key={`${field.name}#${widget}`}
          className={cn("absolute z-20 cursor-pointer border text-[10px] leading-none", selected === field.name ? "border-2 border-brand bg-brand/15" : "border-brand/70 bg-brand/5 hover:bg-brand/10")}
          style={{ left: rect[0] * zoom, top: rect[1] * zoom, width: (rect[2] - rect[0]) * zoom, height: (rect[3] - rect[1]) * zoom }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(field.name);
          }}
          onContextMenu={(e) => {
            onSelect(field.name);
            openContextMenu(e, [{ label: t("„{name}“ löschen", { name: field.name }), icon: Trash2, danger: true, onSelect: () => void edit(doc, "form_delete_field", { field: field.name }) }]);
          }}
        >
          <span className="absolute -top-3.5 left-0 rounded-t bg-brand px-1 py-0.5 whitespace-nowrap text-white">{field.name}</span>
        </div>
      ))}
    </>
  );
}

/** The selected field's properties: name, tooltip, required, read-only, multiline, list entries. */
export function FieldPanel({ doc, field, onClose }: { doc: OpenDoc; field: FormField; onClose: () => void }) {
  const edit = useDocs((s) => s.edit);
  const [name, setName] = useState(field.name);
  const [tooltip, setTooltip] = useState(field.tooltip ?? "");
  const [options, setOptions] = useState((field.options ?? []).map((o) => (typeof o === "string" ? o : o.label)).join(", "));
  useEffect(() => {
    setName(field.name);
    setTooltip(field.tooltip ?? "");
    setOptions((field.options ?? []).map((o) => (typeof o === "string" ? o : o.label)).join(", "));
  }, [field]);
  const set = (props: Record<string, unknown>) => void edit(doc.id, "form_set_props", { field: field.name, ...props });
  const input = "h-8 w-full rounded border border-line bg-surface px-2 text-sm outline-none focus:border-brand";

  return (
    <aside className="flex w-[280px] shrink-0 flex-col gap-3 border-l border-line bg-panel p-3 text-sm">
      <div className="flex items-center justify-between">
        <span className="font-semibold">{TYPE_NAMES[field.type] ?? field.type}</span>
        <button type="button" className="text-xs text-muted hover:text-ink" onClick={onClose}>
          {t("Schließen")}
        </button>
      </div>
      <label className="flex flex-col gap-1">
        {t("Name")}
        <input className={input} value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== field.name && set({ name: name.trim() })} />
      </label>
      <label className="flex flex-col gap-1">
        {t("Hinweis (Tooltip)")}
        <input className={input} value={tooltip} onChange={(e) => setTooltip(e.target.value)} onBlur={() => tooltip !== (field.tooltip ?? "") && set({ tooltip })} />
      </label>
      {(field.type === "combo" || field.type === "list") && (
        <label className="flex flex-col gap-1">
          {t("Einträge (mit Komma getrennt)")}
          <input className={input} value={options} onChange={(e) => setOptions(e.target.value)} onBlur={() => set({ options: options.split(",").map((s) => s.trim()).filter(Boolean) })} />
        </label>
      )}
      <label className="flex items-center gap-2">
        <input type="checkbox" className="accent-brand" checked={field.required} onChange={(e) => set({ required: e.target.checked })} /> {t("Pflichtfeld")}
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" className="accent-brand" checked={field.read_only} onChange={(e) => set({ read_only: e.target.checked })} /> {t("Schreibgeschützt")}
      </label>
      {field.type === "text" && (
        <label className="flex items-center gap-2">
          <input type="checkbox" className="accent-brand" checked={Boolean(field.multiline)} onChange={(e) => set({ multiline: e.target.checked })} /> {t("Mehrzeilig")}
        </label>
      )}
      <Button
        className="mt-2 text-danger"
        onClick={() => {
          void edit(doc.id, "form_delete_field", { field: field.name });
          onClose();
        }}
      >
        <Trash2 size={15} /> {t("Feld löschen")}
      </Button>
    </aside>
  );
}
