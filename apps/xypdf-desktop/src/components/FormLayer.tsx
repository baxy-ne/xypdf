import { useEffect, useState } from "react";
import { t } from "@/lib/i18n";
import type { FieldOption, FormField, Rect } from "@/lib/pageData";
import { useDocs } from "@/lib/store";
import { cn } from "./ui";

export type PlacedWidget = { field: FormField; widget: number; rect: Rect };

/** All widgets of `fields` on `page`: one per radio button or repeated field. */
export function widgetsOn(fields: FormField[], page: number): PlacedWidget[] {
  const out: PlacedWidget[] = [];
  for (const field of fields) {
    const widgets = field.widgets?.length
      ? field.widgets
      : field.page && field.rect
        ? [{ widget: 1, page: field.page, rect: field.rect, rotation: 0 }]
        : [];
    for (const w of widgets) if (w.page === page) out.push({ field, widget: w.widget, rect: w.rect });
  }
  return out;
}

const optionValue = (o: FieldOption) => (typeof o === "string" ? o : o.value);
const optionLabel = (o: FieldOption) => (typeof o === "string" ? o : o.label);

/** Inputs over the form fields of one page. Values are written through the engine (form_fill). */
export function FormLayer({ doc, widgets, zoom }: { doc: number; widgets: PlacedWidget[]; zoom: number }) {
  const edit = useDocs((s) => s.edit);
  const fill = (name: string, value: unknown) => void edit(doc, "form_fill", { values: { [name]: value } });

  return (
    <>
      {widgets.map(({ field, widget, rect }) => {
        const style = {
          left: rect[0] * zoom,
          top: rect[1] * zoom,
          width: Math.max(4, (rect[2] - rect[0]) * zoom),
          height: Math.max(4, (rect[3] - rect[1]) * zoom),
        };
        const key = `${field.name}#${widget}`;
        const title = field.tooltip ?? field.name;
        const disabled = field.read_only;
        switch (field.type) {
          case "text":
            return <TextField key={key} field={field} style={style} zoom={zoom} title={title} onCommit={(v) => fill(field.name, v)} />;
          case "checkbox": {
            // The page picture shows the tick; this is the click target over it.
            const checked = Boolean(field.value);
            return (
              <button
                key={key}
                type="button"
                role="checkbox"
                title={title}
                disabled={disabled}
                aria-checked={checked}
                className="form-widget absolute"
                style={style}
                onClick={() => fill(field.name, checked ? false : { widget })}
              />
            );
          }
          case "radio": {
            const on = field.on_widgets?.includes(widget) ?? false;
            return (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={on}
                title={title}
                disabled={disabled}
                className="form-widget absolute"
                style={{ ...style, borderRadius: "50%" }}
                onClick={() => !on && fill(field.name, { widget })}
              />
            );
          }
          case "combo":
          case "list": {
            const options = field.options ?? [];
            if (field.type === "combo" && field.editable) {
              return <TextField key={key} field={field} style={style} zoom={zoom} title={title} onCommit={(v) => fill(field.name, v)} list={options.map(optionValue)} />;
            }
            const multiple = field.type === "list" && field.multi_select;
            const value = multiple ? (Array.isArray(field.value) ? (field.value as string[]) : []) : ((field.value as string | null) ?? "");
            return (
              <select
                key={key}
                title={title}
                disabled={disabled}
                multiple={multiple}
                value={value}
                className="form-widget form-input absolute"
                style={{ ...style, fontSize: Math.max(8, Math.min(14, (rect[3] - rect[1]) * 0.6)) * zoom }}
                onChange={(e) => fill(field.name, multiple ? [...e.target.selectedOptions].map((o) => o.value) : e.target.value)}
              >
                {!multiple && <option value="">–</option>}
                {options.map((o) => (
                  <option key={optionValue(o)} value={optionValue(o)}>
                    {optionLabel(o)}
                  </option>
                ))}
              </select>
            );
          }
          case "signature":
            return (
              <div key={key} title={title} className="form-widget pointer-events-none absolute flex items-center justify-center text-brand" style={style}>
                <span style={{ fontSize: 11 * zoom }}>{t("Unterschriftsfeld")}</span>
              </div>
            );
          default:
            return null;
        }
      })}
    </>
  );
}

/** A text field: edited locally, written to the document when it loses focus or on Enter. */
function TextField({
  field,
  style,
  zoom,
  title,
  onCommit,
  list,
}: {
  field: FormField;
  style: React.CSSProperties;
  zoom: number;
  title: string;
  onCommit: (value: string) => void;
  list?: string[];
}) {
  const stored = typeof field.value === "string" ? field.value : "";
  const [value, setValue] = useState(stored);
  const [focused, setFocused] = useState(false);
  useEffect(() => setValue(stored), [stored]);
  const height = Number(style.height) / zoom;
  const fontSize = Math.max(7, Math.min(12, field.multiline ? 11 : height * 0.62)) * zoom;
  const listId = list ? `list-${field.name}` : undefined;
  const commit = () => {
    setFocused(false);
    if (value !== stored) onCommit(value);
  };
  const common = {
    title,
    disabled: field.read_only,
    value: focused ? value : (field.display ?? value),
    className: cn("form-widget form-input absolute", field.required && "form-required"),
    style: { ...style, fontSize, padding: `0 ${2 * zoom}px` },
    onFocus: () => setFocused(true),
    onBlur: commit,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setValue(e.target.value),
  };
  if (field.multiline) {
    return <textarea {...common} style={{ ...common.style, resize: "none", paddingTop: 2 * zoom }} onKeyDown={(e) => e.key === "Escape" && (setValue(stored), e.currentTarget.blur())} />;
  }
  return (
    <>
      <input
        {...common}
        list={listId}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            setValue(stored);
            e.currentTarget.blur();
          }
        }}
      />
      {list && (
        <datalist id={listId}>
          {list.map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
      )}
    </>
  );
}

