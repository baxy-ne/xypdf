import { ArrowLeft, ArrowRight, Redo2, Save, SaveAll, Undo2 } from "lucide-react";
import { type OpenDoc, useDocs } from "@/lib/store";
import { Button, IconButton } from "./ui";

/** Back/forward, save and undo/redo: the same buttons at the start of every document toolbar. */
export function DocActions({ doc }: { doc: OpenDoc }) {
  const { save, edit, goBack, goForward } = useDocs();
  return (
    <>
      <IconButton label="Zurück (Alt ←, Maustaste 4)" onClick={() => goBack()}>
        <ArrowLeft size={18} />
      </IconButton>
      <IconButton label="Vor (Alt →, Maustaste 5)" onClick={() => goForward()}>
        <ArrowRight size={18} />
      </IconButton>
      <div className="mx-1 h-5 w-px bg-line" />
      <Button
        variant="ghost"
        className="h-8 px-2.5"
        title="Speichern (Strg S)"
        disabled={!doc.dirty && doc.path !== null}
        onClick={() => void save(doc.id)}
      >
        <Save size={16} /> Speichern
      </Button>
      <Button variant="ghost" className="h-8 px-2.5" title="Speichern unter (Strg Umschalt S)" onClick={() => void save(doc.id, true)}>
        <SaveAll size={16} /> <span className="hidden xl:inline">Speichern unter…</span>
      </Button>
      <Button variant="ghost" className="h-8 px-2.5" title="Rückgängig (Strg Z)" disabled={!doc.canUndo} onClick={() => void edit(doc.id, "edit_undo")}>
        <Undo2 size={16} /> <span className="hidden xl:inline">Rückgängig</span>
      </Button>
      <IconButton label="Wiederholen (Strg Y)" disabled={!doc.canRedo} onClick={() => void edit(doc.id, "edit_redo")}>
        <Redo2 size={18} />
      </IconButton>
      <div className="mx-1 h-5 w-px bg-line" />
    </>
  );
}
