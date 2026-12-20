import { Eye, EyeOff } from "lucide-react";
import { t } from "@/lib/i18n";
import { useToolData } from "@/lib/pageData";
import { type OpenDoc, useDocs } from "@/lib/store";
import { cn } from "./ui";

type Layer = { name: string; visible: boolean; initial: boolean };
type Row = { depth: number; layer?: number; name?: string | null; label?: string };

/** Optional content (layers): show or hide each, in the document's own order and grouping. */
export function Layers({ doc }: { doc: OpenDoc }) {
  const edit = useDocs((s) => s.edit);
  const info = useToolData<{ layers: Layer[]; layer_order: Row[] }>(doc.id, doc.revision, "doc_info", {});
  const layers = info?.layers ?? [];
  if (!layers.length) return <p className="px-4 py-6 text-center text-sm text-muted">{t("Dieses Dokument hat keine Ebenen.")}</p>;
  const rows: Row[] = info?.layer_order.length ? info.layer_order : layers.map((l, i) => ({ depth: 0, layer: i + 1, name: l.name }));
  return (
    <div className="flex flex-col px-2">
      {rows.map((r, i) => {
        if (r.label !== undefined)
          return (
            <div key={`l${i}`} className="px-2 pt-2 pb-1 text-xs font-semibold text-muted" style={{ paddingLeft: 8 + r.depth * 14 }}>
              {r.label}
            </div>
          );
        const layer = r.layer ? layers[r.layer - 1] : undefined;
        if (!layer || !r.layer) return null;
        const position = r.layer;
        return (
          <button
            key={`${position}-${i}`}
            type="button"
            onClick={() => void edit(doc.id, "layer_set", { layer: position, visible: !layer.visible })}
            className={cn("flex items-center gap-2 rounded py-1 pr-2 text-left text-sm hover:bg-black/5 dark:hover:bg-white/5", !layer.visible && "text-muted")}
            style={{ paddingLeft: 8 + r.depth * 14 }}
            title={layer.visible ? t("Ausblenden") : t("Einblenden")}
          >
            {layer.visible ? <Eye size={15} className="text-brand" /> : <EyeOff size={15} />}
            <span className="min-w-0 flex-1 truncate">{layer.name}</span>
          </button>
        );
      })}
    </div>
  );
}
