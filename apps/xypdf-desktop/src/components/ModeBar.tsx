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
import { t, tc } from "@/lib/i18n";
import type { CommentStyle } from "./CommentLayer";
import { RedactSearch } from "./RedactSearch";
import type { TextStyle } from "./EditLayer";
import { Button, cn } from "./ui";

const DEFAULT_TOOL: Record<Mode, Tool> = { read: "select", organize: "select", fill: "select", edit: "edit-text", comment: "comment-highlight", redact: "redact-text", form: "select" };

/** The document's modes: view, fill & sign, edit, organize pages. */
export function ModeBar({ doc }: { doc: OpenDoc }) {
  const update = useDocs((s) => s.update);
  const modes: [Mode, string, LucideIcon][] = [
    ["read", t("Ansehen"), Eye],
    ["comment", t("Kommentieren"), MessageSquare],
    ["fill", t("Ausfüllen & Unterschreiben"), PenLine],
    ["edit", t("Bearbeiten"), Pencil],
    ["redact", t("Schwärzen"), EyeOff],
    ["form", t("Formular erstellen"), FormInput],
    ["organize", t("Seiten organisieren"), LayoutGrid],
  ];
  return (
    <div role="tablist" aria-label={t("Modus")} className="flex rounded-lg bg-panel p-0.5">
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
      ["select", t("Auswählen"), MousePointer2],
      ["fill-text", t("Text"), Type],
      ["fill-check", t("Häkchen"), Check],
      ["fill-cross", t("Kreuz"), X],
      ["fill-dot", t("Punkt"), Circle],
      ["fill-line", t("Linie"), Minus],
      ["fill-date", t("Datum"), CalendarDays],
      ["fill-signature", t("Unterschrift"), Signature],
      ["fill-initials", t("Initialen"), Signature],
    ];
    const signature = savedMark("signature");
    return (
      <div className={row}>
        {tools.map(([tool, label, icon]) => (
          <ToolButton key={tool} active={doc.tool === tool} label={label} icon={icon} onClick={() => setTool(tool)} />
        ))}
        <div className="mx-1 h-5 w-px bg-line" />
        <label className="flex items-center gap-1.5 text-sm text-muted">
          {t("Schriftgröße")}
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
              title={t("Findet Linien, Kästchen und Tabellenzellen und macht daraus ausfüllbare Felder")}
              onClick={async () => {
                const found = await edit<{ fields?: unknown[]; count?: number }>(doc.id, "form_detect_fields", { add: true });
                if (found) {
                  const n = found.count ?? found.fields?.length ?? 0;
                  inform(n ? t("{n} Formularfelder erkannt. Klicke hinein, um sie auszufüllen.", { n }) : t("Keine Felder gefunden. Nutze die Werkzeuge oben, um Text und Häkchen frei zu setzen."));
                }
              }}
            >
              <ScanSearch size={16} /> {t("Felder automatisch erkennen")}
            </Button>
          </>
        )}
        <div className="flex-1" />
        <span className="text-xs text-muted">
          {signature ? `${t("Unterschrift gespeichert")} · ` : ""}
          <button type="button" className="text-brand hover:underline" onClick={() => onCreateMark("signature")}>
            {signature ? t("ändern") : t("Unterschrift erstellen")}
          </button>
          {signature && (
            <>
              {" · "}
              <button type="button" className="text-brand hover:underline" onClick={() => void forgetMark("signature").then(() => refresh((n) => n + 1))}>
                {t("löschen")}
              </button>
            </>
          )}
        </span>
        <span className="ml-3 hidden text-xs text-muted xl:inline">{doc.tool === "select" ? t("Klicke in die blauen Formularfelder, um sie auszufüllen.") : t("Klicke auf eine freie Stelle, um das Element zu setzen. In Formularfelder klickst du einfach hinein.")}</span>
      </div>
    );
  }

  if (doc.mode === "form") {
    const tools: [Tool, string, LucideIcon][] = [
      ["select", t("Auswählen"), MousePointer2],
      ["form-text", tc("form", "Textfeld"), TextCursor],
      ["form-date", t("Datum"), CalendarRange],
      ["form-checkbox", t("Kontrollkästchen"), CheckSquare],
      ["form-radio", t("Optionsfeld"), CircleDot],
      ["form-combo", t("Auswahlliste"), ListChecks],
      ["form-list", t("Listenfeld"), List],
      ["form-button", t("Schaltfläche"), SquareMousePointer],
      ["form-signature", t("Unterschrift"), Signature],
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
            if (found) inform(t("{n} Felder automatisch erkannt.", { n: found.count ?? found.fields?.length ?? 0 }));
          }}
        >
          <ScanSearch size={16} /> {t("Felder automatisch erkennen")}
        </Button>
        <div className="flex-1" />
        <span className="hidden text-xs text-muted xl:inline">
          {doc.tool === "select" ? t("Klicke auf ein Feld, um seine Eigenschaften zu ändern.") : t("Ziehe auf der Seite einen Rahmen für das neue Feld auf.")}
        </span>
      </div>
    );
  }

  if (doc.mode === "redact") {
    const apply = async () => {
      const choice = await ask({
        title: t("Schwärzung anwenden?"),
        message:
          t("Alles unter den roten Markierungen (Text, Bilder, Grafiken, Kommentare, Formularfelder) wird endgültig entfernt und durch schwarze Kästen ersetzt. Das lässt sich nach dem Speichern nicht rückgängig machen. Speichere das Ergebnis am besten als neue Datei."),
        buttons: [
          { id: "cancel", label: t("Abbrechen") },
          { id: "apply", label: t("Endgültig schwärzen"), primary: true, danger: true },
        ],
      });
      if (choice !== "apply") return;
      if (await edit(doc.id, "redact_apply", {})) inform(t("Geschwärzt. Speichere jetzt mit „Speichern unter…“, damit das Original erhalten bleibt."));
    };
    return (
      <div className={row}>
        <ToolButton active={doc.tool === "redact-text"} label={t("Text markieren")} icon={TextSelect} onClick={() => setTool("redact-text")} />
        <ToolButton active={doc.tool === "redact-area"} label={t("Bereich markieren")} icon={SquareDashed} onClick={() => setTool("redact-area")} />
        <Button variant="ghost" className="h-8 px-2.5" onClick={() => setRedactSearch(true)}>
          <ScanLine size={16} /> {t("Suchen und schwärzen…")}
        </Button>
        <Button variant="ghost" className="h-8 px-2.5" onClick={() => void edit(doc.id, "redact_mark", { page: doc.page, whole_pages: true })}>
          <SquareDashed size={16} /> {t("Ganze Seite {page}", { page: doc.page })}
        </Button>
        <Button variant="ghost" className="h-8 px-2.5" onClick={() => void edit(doc.id, "redact_clear", {})}>
          <Eraser size={16} /> {tc("redact", "Markierungen entfernen")}
        </Button>
        <div className="mx-1 h-5 w-px bg-line" />
        <Button variant="primary" className="h-8 px-3" onClick={() => void apply()}>
          <EyeOff size={16} /> {t("Schwärzung anwenden")}
        </Button>
        <Button
          variant="ghost"
          className="h-8 px-2.5"
          title={t("Entfernt Metadaten, versteckte Ebenen, Anhänge, Skripte und anderes Unsichtbare")}
          onClick={() => void edit(doc.id, "doc_remove_hidden", {}).then((r) => r && inform(t("Ausgeblendete Informationen wurden entfernt.")))}
        >
          <BrushCleaning size={16} /> {t("Versteckte Daten entfernen")}
        </Button>
        <div className="flex-1" />
        <span className="hidden text-xs text-muted xl:inline">{t("Markiere, was weg soll. Erst „Schwärzung anwenden“ entfernt es endgültig.")}</span>
        {redactSearch && <RedactSearch doc={doc} onClose={() => setRedactSearch(false)} />}
      </div>
    );
  }

  if (doc.mode === "comment") {
    const tools: [Tool, string, LucideIcon][] = [
      ["comment-highlight", t("Hervorheben"), Highlighter],
      ["comment-underline", t("Unterstreichen"), Underline],
      ["comment-strikeout", t("Durchstreichen"), Strikethrough],
      ["comment-note", t("Notiz"), StickyNote],
      ["comment-textbox", t("Textfeld"), TextCursorInput],
      ["comment-rect", t("Rechteck"), RectangleHorizontal],
      ["comment-oval", t("Oval"), CircleDashed],
      ["comment-line", t("Linie"), Slash],
      ["comment-arrow", t("Pfeil"), ArrowUpRight],
      ["comment-ink", t("Freihand"), PencilLine],
      ["comment-stamp", t("Stempel"), Stamp],
    ];
    const set = (change: Partial<CommentStyle>) => setCommentStyle({ ...commentStyle, ...change });
    const swatches = ["#FFE14D", "#7CE07C", "#7CC4FF", "#FF9AD5", "#D1242F", "#1F6FEB", "#000000"];
    return (
      <div className={row}>
        {tools.map(([tool, label, icon]) => (
          <ToolButton key={tool} active={doc.tool === tool} label={label} icon={icon} onClick={() => setTool(tool)} />
        ))}
        <div className="mx-1 h-5 w-px bg-line" />
        <div className="flex items-center gap-1" role="radiogroup" aria-label={t("Farbe")}>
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
          <input type="color" value={commentStyle.color} title={t("Eigene Farbe")} onChange={(e) => set({ color: e.target.value })} className="h-6 w-7 cursor-pointer rounded border border-line bg-surface p-0.5" />
        </div>
        {["comment-rect", "comment-oval", "comment-line", "comment-arrow", "comment-ink"].includes(doc.tool) && (
          <select value={commentStyle.width} onChange={(e) => set({ width: Number(e.target.value) })} className="h-7 rounded border border-line bg-surface px-1 text-sm" title={t("Linienstärke")}>
            {[0.5, 1, 2, 3, 4, 6, 8].map((w) => (
              <option key={w} value={w}>
                {w} pt
              </option>
            ))}
          </select>
        )}
        {doc.tool === "comment-stamp" && (
          <select value={commentStyle.stamp} onChange={(e) => set({ stamp: e.target.value })} className="h-7 rounded border border-line bg-surface px-1 text-sm" title={t("Stempel")}>
            {[
              ["approved", t("Genehmigt")],
              ["completed", t("Erledigt")],
              ["confidential", t("Vertraulich")],
              ["draft", t("Entwurf")],
              ["final", t("Endgültig")],
              ["for comment", t("Zur Stellungnahme")],
              ["not approved", t("Nicht genehmigt")],
              ["void", t("Ungültig")],
              ["accepted", t("Angenommen")],
              ["rejected", t("Abgelehnt")],
              ["sign here", t("Hier unterschreiben")],
              ["initial here", t("Hier abzeichnen")],
              ["witness", t("Zeuge")],
            ].map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        )}
        <div className="flex-1" />
        <ToolButton active={commentsOpen} label={t("Kommentarliste")} icon={MessagesSquare} onClick={toggleComments} />
      </div>
    );
  }

  if (doc.mode === "edit") {
    const addImage = async () => {
      const picked = await openDialog({ multiple: false, filters: [{ name: t("Bilder"), extensions: ["png", "jpg", "jpeg", "tif", "tiff", "gif", "bmp"] }] });
      if (typeof picked === "string") await edit(doc.id, "page_add_image", { page: doc.page, path: picked });
    };
    const set = (change: Partial<TextStyle>) => setTextStyle({ ...textStyle, ...change });
    return (
      <div className={row}>
        <ToolButton active={doc.tool === "edit-text"} label={t("Text bearbeiten & verschieben")} icon={MousePointer2} onClick={() => setTool("edit-text")} />
        <ToolButton active={doc.tool === "add-text"} label={t("Text hinzufügen")} icon={Type} onClick={() => setTool("add-text")} />
        <ToolButton active={doc.tool === "add-link"} label={t("Link")} icon={Link2} onClick={() => setTool("add-link")} />
        <Button variant="ghost" className="h-8 px-2.5" onClick={() => void addImage()}>
          <ImagePlus size={16} /> {t("Bild hinzufügen")}
        </Button>
        <div className="mx-1 h-5 w-px bg-line" />
        <span className="text-sm text-muted">{t("Neuer Text:")}</span>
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
        <Button variant="ghost" className={cn("h-8 w-8 px-0", textStyle.bold && "bg-brand-soft text-brand")} title={t("Fett")} onClick={() => set({ bold: !textStyle.bold })}>
          <Bold size={16} />
        </Button>
        <Button variant="ghost" className={cn("h-8 w-8 px-0", textStyle.italic && "bg-brand-soft text-brand")} title={t("Kursiv")} onClick={() => set({ italic: !textStyle.italic })}>
          <Italic size={16} />
        </Button>
        <input type="color" value={textStyle.color} title={t("Farbe")} onChange={(e) => set({ color: e.target.value })} className="h-7 w-9 cursor-pointer rounded border border-line bg-surface p-0.5" />
        <div className="flex-1" />
        <span className="hidden text-xs text-muted xl:inline">
          {doc.tool === "add-text" ? t("Klicke auf die Seite, wo der Text hin soll.") : t("Klicke auf Text, um ihn zu ändern. Ziehe Text oder Bilder, um sie zu verschieben.")}
        </span>
      </div>
    );
  }
  return null;
}
