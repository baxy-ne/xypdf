import { open as openDialog } from "@tauri-apps/plugin-dialog";
import {
  ArrowUpRight,
  CalendarRange,
  CheckSquare,
  CircleDot,
  FormInput,
  Link2,
  List,
  ListChecks,
  SquareMousePointer,
  TextCursor,
  BrushCleaning,
  Eraser,
  EyeOff,
  ScanLine,
  SquareDashed,
  TextSelect,
  Bold,
  Highlighter,
  MessageSquare,
  MessagesSquare,
  RectangleHorizontal,
  Slash,
  Stamp,
  Strikethrough,
  StickyNote,
  TextCursorInput,
  Underline,
  CalendarDays,
  Check,
  Circle,
  CircleDashed,
  Eye,
  ImagePlus,
  Italic,
  LayoutGrid,
  Minus,
  MousePointer2,
  PenLine,
  ScanSearch,
  Pencil,
  PencilLine,
  Signature,
  Type,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useState } from "react";
import { forgetMark, type MarkKind, savedMark } from "@/lib/signature";
import { type Mode, type OpenDoc, type Tool, useDocs } from "@/lib/store";
import { ask } from "@/lib/dialogs";
import type { CommentStyle } from "./CommentLayer";
import { RedactSearch } from "./RedactSearch";
import type { TextStyle } from "./EditLayer";
import { Button, cn } from "./ui";

const DEFAULT_TOOL: Record<Mode, Tool> = { read: "select", organize: "select", fill: "select", edit: "edit-text", comment: "comment-highlight", redact: "redact-text", form: "select" };

/** The document's modes: view, fill & sign, edit, organize pages. */
export function ModeBar({ doc }: { doc: OpenDoc }) {
  const update = useDocs((s) => s.update);
  const modes: [Mode, string, LucideIcon][] = [
    ["read", "Ansehen", Eye],
    ["comment", "Kommentieren", MessageSquare],
    ["fill", "Ausfüllen & Unterschreiben", PenLine],
    ["edit", "Bearbeiten", Pencil],
    ["redact", "Schwärzen", EyeOff],
    ["form", "Formular erstellen", FormInput],
    ["organize", "Seiten organisieren", LayoutGrid],
  ];
  return (
    <div role="tablist" aria-label="Modus" className="flex rounded-lg bg-panel p-0.5">
      {modes.map(([mode, label, Icon]) => (
        <button
          key={mode}
          type="button"
          role="tab"
          aria-selected={doc.mode === mode}
          onClick={() => update(doc.id, { mode, tool: DEFAULT_TOOL[mode], ...(mode === "organize" ? { selection: [doc.page] } : {}) })}
          className={cn(
            "flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm",
            doc.mode === mode ? "bg-surface font-medium text-brand shadow-sm" : "text-muted hover:text-ink",
          )}
        >
          <Icon size={15} /> <span className="hidden lg:inline">{label}</span>
        </button>
      ))}
    </div>
  );
}

function ToolButton({ active, label, icon: Icon, onClick }: { active: boolean; label: string; icon: LucideIcon; onClick: () => void }) {
  return (
    <Button variant="ghost" className={cn("h-8 px-2.5", active && "bg-brand-soft text-brand")} aria-pressed={active} onClick={onClick}>
      <Icon size={16} /> {label}
    </Button>
  );
}

/** The second toolbar row of Fill & Sign and Edit. */
export function ModeTools({
  doc,
  fillSize,
  setFillSize,
  textStyle,
  setTextStyle,
  onCreateMark,
  hasFields,
  commentStyle,
  setCommentStyle,
  commentsOpen,
  toggleComments,
}: {
  doc: OpenDoc;
  fillSize: number;
  setFillSize: (v: number) => void;
  textStyle: TextStyle;
  setTextStyle: (s: TextStyle) => void;
  onCreateMark: (kind: MarkKind) => void;
  /** Whether the document has form fields (null: not known yet). */
  hasFields: boolean | null;
  commentStyle: CommentStyle;
  setCommentStyle: (s: CommentStyle) => void;
  commentsOpen: boolean;
  toggleComments: () => void;
}) {
  const { update, edit, inform } = useDocs();
  const [, refresh] = useState(0);
  const [redactSearch, setRedactSearch] = useState(false);
  const setTool = (tool: Tool) => update(doc.id, { tool });
  const row = "flex min-h-10 shrink-0 flex-wrap items-center gap-1 border-b border-line bg-panel px-2 py-1";

  if (doc.mode === "fill") {
    const tools: [Tool, string, LucideIcon][] = [
      ["select", "Auswählen", MousePointer2],
      ["fill-text", "Text", Type],
      ["fill-check", "Häkchen", Check],
      ["fill-cross", "Kreuz", X],
      ["fill-dot", "Punkt", Circle],
      ["fill-line", "Linie", Minus],
      ["fill-date", "Datum", CalendarDays],
      ["fill-signature", "Unterschrift", Signature],
      ["fill-initials", "Initialen", Signature],
    ];
    const signature = savedMark("signature");
    return (
      <div className={row}>
        {tools.map(([tool, label, icon]) => (
          <ToolButton key={tool} active={doc.tool === tool} label={label} icon={icon} onClick={() => setTool(tool)} />
        ))}
        <div className="mx-1 h-5 w-px bg-line" />
        <label className="flex items-center gap-1.5 text-sm text-muted">
          Schriftgröße
          <select value={fillSize} onChange={(e) => setFillSize(Number(e.target.value))} className="h-7 rounded border border-line bg-surface px-1 text-ink">
            {[8, 9, 10, 11, 12, 14, 16, 18, 20, 24].map((v) => (
              <option key={v} value={v}>
                {v} pt
              </option>
            ))}
          </select>
        </label>
        {hasFields === false && (
          <>
            <div className="mx-1 h-5 w-px bg-line" />
            <Button
              variant="ghost"
              className="h-8 px-2.5 text-brand"
              title="Findet Linien, Kästchen und Tabellenzellen und macht daraus ausfüllbare Felder"
              onClick={async () => {
                const found = await edit<{ fields?: unknown[]; count?: number }>(doc.id, "form_detect_fields", { add: true });
                if (found) {
                  const n = found.count ?? found.fields?.length ?? 0;
                  inform(n ? `${n} Formularfelder erkannt. Klicke hinein, um sie auszufüllen.` : "Keine Felder gefunden. Nutze die Werkzeuge oben, um Text und Häkchen frei zu setzen.");
                }
              }}
            >
              <ScanSearch size={16} /> Felder automatisch erkennen
            </Button>
          </>
        )}
        <div className="flex-1" />
        <span className="text-xs text-muted">
          {signature ? "Unterschrift gespeichert · " : ""}
          <button type="button" className="text-brand hover:underline" onClick={() => onCreateMark("signature")}>
            {signature ? "ändern" : "Unterschrift erstellen"}
          </button>
          {signature && (
            <>
              {" · "}
              <button type="button" className="text-brand hover:underline" onClick={() => void forgetMark("signature").then(() => refresh((n) => n + 1))}>
                löschen
              </button>
            </>
          )}
        </span>
        <span className="ml-3 hidden text-xs text-muted xl:inline">{doc.tool === "select" ? "Klicke in die blauen Formularfelder, um sie auszufüllen." : "Klicke auf eine freie Stelle, um das Element zu setzen. In Formularfelder klickst du einfach hinein."}</span>
      </div>
    );
  }

  if (doc.mode === "form") {
    const tools: [Tool, string, LucideIcon][] = [
      ["select", "Auswählen", MousePointer2],
      ["form-text", "Textfeld", TextCursor],
      ["form-date", "Datum", CalendarRange],
      ["form-checkbox", "Kontrollkästchen", CheckSquare],
      ["form-radio", "Optionsfeld", CircleDot],
      ["form-combo", "Auswahlliste", ListChecks],
      ["form-list", "Listenfeld", List],
      ["form-button", "Schaltfläche", SquareMousePointer],
      ["form-signature", "Unterschrift", Signature],
    ];
    return (
      <div className={row}>
        {tools.map(([tool, label, icon]) => (
          <ToolButton key={tool} active={doc.tool === tool} label={label} icon={icon} onClick={() => setTool(tool)} />
        ))}
        <div className="mx-1 h-5 w-px bg-line" />
        <Button
          variant="ghost"
          className="h-8 px-2.5 text-brand"
          onClick={async () => {
            const found = await edit<{ fields?: unknown[]; count?: number }>(doc.id, "form_detect_fields", { add: true });
            if (found) inform(`${found.count ?? found.fields?.length ?? 0} Felder automatisch erkannt.`);
          }}
        >
          <ScanSearch size={16} /> Felder automatisch erkennen
        </Button>
        <div className="flex-1" />
        <span className="hidden text-xs text-muted xl:inline">
          {doc.tool === "select" ? "Klicke auf ein Feld, um seine Eigenschaften zu ändern." : "Ziehe auf der Seite einen Rahmen für das neue Feld auf."}
        </span>
      </div>
    );
  }

  if (doc.mode === "redact") {
    const apply = async () => {
      const choice = await ask({
        title: "Schwärzung anwenden?",
        message:
          "Alles unter den roten Markierungen (Text, Bilder, Grafiken, Kommentare, Formularfelder) wird endgültig entfernt und durch schwarze Kästen ersetzt. Das lässt sich nach dem Speichern nicht rückgängig machen. Speichere das Ergebnis am besten als neue Datei.",
        buttons: [
          { id: "cancel", label: "Abbrechen" },
          { id: "apply", label: "Endgültig schwärzen", primary: true, danger: true },
        ],
      });
      if (choice !== "apply") return;
      if (await edit(doc.id, "redact_apply", {})) inform("Geschwärzt. Speichere jetzt mit „Speichern unter…“, damit das Original erhalten bleibt.");
    };
    return (
      <div className={row}>
        <ToolButton active={doc.tool === "redact-text"} label="Text markieren" icon={TextSelect} onClick={() => setTool("redact-text")} />
        <ToolButton active={doc.tool === "redact-area"} label="Bereich markieren" icon={SquareDashed} onClick={() => setTool("redact-area")} />
        <Button variant="ghost" className="h-8 px-2.5" onClick={() => setRedactSearch(true)}>
          <ScanLine size={16} /> Suchen und schwärzen…
        </Button>
        <Button variant="ghost" className="h-8 px-2.5" onClick={() => void edit(doc.id, "redact_mark", { page: doc.page, whole_pages: true })}>
          <SquareDashed size={16} /> Ganze Seite {doc.page}
        </Button>
        <Button variant="ghost" className="h-8 px-2.5" onClick={() => void edit(doc.id, "redact_clear", {})}>
          <Eraser size={16} /> Markierungen entfernen
        </Button>
        <div className="mx-1 h-5 w-px bg-line" />
        <Button variant="primary" className="h-8 px-3" onClick={() => void apply()}>
          <EyeOff size={16} /> Schwärzung anwenden
        </Button>
        <Button
          variant="ghost"
          className="h-8 px-2.5"
          title="Entfernt Metadaten, versteckte Ebenen, Anhänge, Skripte und anderes Unsichtbare"
          onClick={() => void edit(doc.id, "doc_remove_hidden", {}).then((r) => r && inform("Ausgeblendete Informationen wurden entfernt."))}
        >
          <BrushCleaning size={16} /> Versteckte Daten entfernen
        </Button>
        <div className="flex-1" />
        <span className="hidden text-xs text-muted xl:inline">Markiere, was weg soll. Erst „Schwärzung anwenden“ entfernt es endgültig.</span>
        {redactSearch && <RedactSearch doc={doc} onClose={() => setRedactSearch(false)} />}
      </div>
    );
  }

  if (doc.mode === "comment") {
    const tools: [Tool, string, LucideIcon][] = [
      ["comment-highlight", "Hervorheben", Highlighter],
      ["comment-underline", "Unterstreichen", Underline],
      ["comment-strikeout", "Durchstreichen", Strikethrough],
      ["comment-note", "Notiz", StickyNote],
      ["comment-textbox", "Textfeld", TextCursorInput],
      ["comment-rect", "Rechteck", RectangleHorizontal],
      ["comment-oval", "Oval", CircleDashed],
      ["comment-line", "Linie", Slash],
      ["comment-arrow", "Pfeil", ArrowUpRight],
      ["comment-ink", "Freihand", PencilLine],
      ["comment-stamp", "Stempel", Stamp],
    ];
    const set = (change: Partial<CommentStyle>) => setCommentStyle({ ...commentStyle, ...change });
    const swatches = ["#FFE14D", "#7CE07C", "#7CC4FF", "#FF9AD5", "#D1242F", "#1F6FEB", "#000000"];
    return (
      <div className={row}>
        {tools.map(([tool, label, icon]) => (
          <ToolButton key={tool} active={doc.tool === tool} label={label} icon={icon} onClick={() => setTool(tool)} />
        ))}
        <div className="mx-1 h-5 w-px bg-line" />
        <div className="flex items-center gap-1" role="radiogroup" aria-label="Farbe">
          {swatches.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={commentStyle.color.toLowerCase() === c.toLowerCase()}
              title={c}
              onClick={() => set({ color: c })}
              className={cn("h-5 w-5 rounded-full border border-black/20", commentStyle.color.toLowerCase() === c.toLowerCase() && "ring-2 ring-brand ring-offset-1")}
              style={{ background: c }}
            />
          ))}
          <input type="color" value={commentStyle.color} title="Eigene Farbe" onChange={(e) => set({ color: e.target.value })} className="h-6 w-7 cursor-pointer rounded border border-line bg-surface p-0.5" />
        </div>
        {["comment-rect", "comment-oval", "comment-line", "comment-arrow", "comment-ink"].includes(doc.tool) && (
          <select value={commentStyle.width} onChange={(e) => set({ width: Number(e.target.value) })} className="h-7 rounded border border-line bg-surface px-1 text-sm" title="Linienstärke">
            {[0.5, 1, 2, 3, 4, 6, 8].map((w) => (
              <option key={w} value={w}>
                {w} pt
              </option>
            ))}
          </select>
        )}
        {doc.tool === "comment-stamp" && (
          <select value={commentStyle.stamp} onChange={(e) => set({ stamp: e.target.value })} className="h-7 rounded border border-line bg-surface px-1 text-sm" title="Stempel">
            {[
              ["approved", "Genehmigt"],
              ["completed", "Erledigt"],
              ["confidential", "Vertraulich"],
              ["draft", "Entwurf"],
              ["final", "Endgültig"],
              ["for comment", "Zur Stellungnahme"],
              ["not approved", "Nicht genehmigt"],
              ["void", "Ungültig"],
              ["accepted", "Angenommen"],
              ["rejected", "Abgelehnt"],
              ["sign here", "Hier unterschreiben"],
              ["initial here", "Hier abzeichnen"],
              ["witness", "Zeuge"],
            ].map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        )}
        <div className="flex-1" />
        <ToolButton active={commentsOpen} label="Kommentarliste" icon={MessagesSquare} onClick={toggleComments} />
      </div>
    );
  }

  if (doc.mode === "edit") {
    const addImage = async () => {
      const picked = await openDialog({ multiple: false, filters: [{ name: "Bilder", extensions: ["png", "jpg", "jpeg", "tif", "tiff", "gif", "bmp"] }] });
      if (typeof picked === "string") await edit(doc.id, "page_add_image", { page: doc.page, path: picked });
    };
    const set = (change: Partial<TextStyle>) => setTextStyle({ ...textStyle, ...change });
    return (
      <div className={row}>
        <ToolButton active={doc.tool === "edit-text"} label="Text bearbeiten & verschieben" icon={MousePointer2} onClick={() => setTool("edit-text")} />
        <ToolButton active={doc.tool === "add-text"} label="Text hinzufügen" icon={Type} onClick={() => setTool("add-text")} />
        <ToolButton active={doc.tool === "add-link"} label="Link" icon={Link2} onClick={() => setTool("add-link")} />
        <Button variant="ghost" className="h-8 px-2.5" onClick={() => void addImage()}>
          <ImagePlus size={16} /> Bild hinzufügen
        </Button>
        <div className="mx-1 h-5 w-px bg-line" />
        <span className="text-sm text-muted">Neuer Text:</span>
        <select value={textStyle.font} onChange={(e) => set({ font: e.target.value as TextStyle["font"] })} className="h-7 rounded border border-line bg-surface px-1 text-sm">
          <option value="helvetica">Helvetica</option>
          <option value="times">Times</option>
          <option value="courier">Courier</option>
        </select>
        <select value={textStyle.size} onChange={(e) => set({ size: Number(e.target.value) })} className="h-7 rounded border border-line bg-surface px-1 text-sm">
          {[8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48].map((v) => (
            <option key={v} value={v}>
              {v} pt
            </option>
          ))}
        </select>
        <Button variant="ghost" className={cn("h-8 w-8 px-0", textStyle.bold && "bg-brand-soft text-brand")} title="Fett" onClick={() => set({ bold: !textStyle.bold })}>
          <Bold size={16} />
        </Button>
        <Button variant="ghost" className={cn("h-8 w-8 px-0", textStyle.italic && "bg-brand-soft text-brand")} title="Kursiv" onClick={() => set({ italic: !textStyle.italic })}>
          <Italic size={16} />
        </Button>
        <input type="color" value={textStyle.color} title="Farbe" onChange={(e) => set({ color: e.target.value })} className="h-7 w-9 cursor-pointer rounded border border-line bg-surface p-0.5" />
        <div className="flex-1" />
        <span className="hidden text-xs text-muted xl:inline">
          {doc.tool === "add-text" ? "Klicke auf die Seite, wo der Text hin soll." : "Klicke auf Text, um ihn zu ändern. Ziehe Text oder Bilder, um sie zu verschieben."}
        </span>
      </div>
    );
  }
  return null;
}
