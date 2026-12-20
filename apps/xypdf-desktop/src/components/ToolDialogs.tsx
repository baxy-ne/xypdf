import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { openPath, openUrl } from "@tauri-apps/plugin-opener";
import { FolderOpen, Loader2, Lock, LockOpen } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { tool } from "@/lib/engine";
import { t, tc } from "@/lib/i18n";
import { useToolData } from "@/lib/pageData";
import { displayPath, type OpenDoc, useDocs } from "@/lib/store";
import { Modal } from "./Modal";
import { Button, cn } from "./ui";

export type DialogName = "print" | "protect" | "compress" | "ocr" | "export" | "sign" | "properties" | "design" | "compare" | "shortcuts";

const input = "h-9 w-full rounded-md border border-line bg-surface px-2.5 text-sm outline-none focus:border-brand";

function Row({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="grid grid-cols-[150px_1fr] items-start gap-3 text-sm">
      <span className="pt-2">{label}</span>
      <span>
        {children}
        {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
      </span>
    </label>
  );
}

function Choice<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <select className={input} value={value} onChange={(e) => onChange(e.target.value as T)}>
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
}

const base = (doc: OpenDoc) => doc.name.replace(/\.pdf$/i, "");
const folderOf = (doc: OpenDoc) => (doc.path ? doc.path.replace(/[\\/][^\\/]*$/, "") : undefined);
const withExt = (p: string, ext: string) => (p.toLowerCase().endsWith(`.${ext}`) ? p : `${p}.${ext}`);

/** Opens one of the tool dialogs for the active document. */
export function ToolDialog({ name, doc, onClose }: { name: DialogName; doc: OpenDoc; onClose: () => void }) {
  switch (name) {
    case "print":
      return <PrintDialog doc={doc} onClose={onClose} />;
    case "protect":
      return <ProtectDialog doc={doc} onClose={onClose} />;
    case "compress":
      return <CompressDialog doc={doc} onClose={onClose} />;
    case "ocr":
      return <OcrDialog doc={doc} onClose={onClose} />;
    case "export":
      return <ExportDialog doc={doc} onClose={onClose} />;
    case "sign":
      return <SignDialog doc={doc} onClose={onClose} />;
    case "properties":
      return <PropertiesDialog doc={doc} onClose={onClose} />;
    case "design":
      return <DesignDialog doc={doc} onClose={onClose} />;
    case "compare":
      return <CompareDialog doc={doc} onClose={onClose} />;
    case "shortcuts":
      return <ShortcutsDialog onClose={onClose} />;
  }
}

function PrintDialog({ doc, onClose }: { doc: OpenDoc; onClose: () => void }) {
  const { task, inform } = useDocs();
  const printers = useToolData<{ printers: { name: string; default: boolean; two_sided: boolean }[] }>(0, 0, "printers", {});
  const [printer, setPrinter] = useState("");
  const [range, setRange] = useState<"all" | "current" | "custom">("all");
  const [pages, setPages] = useState("");
  const [copies, setCopies] = useState(1);
  const [layout, setLayout] = useState<"fit" | "actual" | "shrink" | "multiple" | "booklet">("fit");
  const [perSheet, setPerSheet] = useState(2);
  const [duplex, setDuplex] = useState<"off" | "long-edge" | "short-edge">("off");
  const [grayscale, setGrayscale] = useState(false);
  const [withComments, setWithComments] = useState(true);
  useEffect(() => {
    if (!printer && printers?.printers.length) setPrinter((printers.printers.find((p) => p.default) ?? printers.printers[0])?.name ?? "");
  }, [printers, printer]);
  const twoSided = printers?.printers.find((p) => p.name === printer)?.two_sided ?? false;

  const print = async () => {
    const args: Record<string, unknown> = { doc: doc.id, printer, copies, layout, grayscale, comments_forms: withComments ? "document-and-markups" : "document" };
    if (range === "current") args.pages = String(doc.page);
    if (range === "custom" && pages.trim()) args.pages = pages.trim();
    if (layout === "multiple") args.per_sheet = perSheet;
    if (twoSided && duplex !== "off") args.duplex = duplex;
    const ok = await task(() => tool("doc_print", args));
    if (ok) {
      inform(t("„{name}“ wurde an {printer} gesendet.", { name: doc.name, printer }));
      onClose();
    }
  };

  return (
    <Modal
      title={t("Drucken")}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t("Abbrechen")}</Button>
          <Button variant="primary" disabled={!printer} onClick={() => void print()}>
            {t("Drucken")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Row label={tc("print", "Drucker")}>
          <select className={input} value={printer} onChange={(e) => setPrinter(e.target.value)}>
            {(printers?.printers ?? []).map((p) => (
              <option key={p.name} value={p.name}>
                {p.name}
                {p.default ? t(" (Standard)") : ""}
              </option>
            ))}
          </select>
        </Row>
        <Row label={t("Seiten")}>
          <Choice value={range} onChange={setRange} options={[["all", t("Alle ({n})", { n: doc.pages.length })], ["current", t("Aktuelle Seite ({page})", { page: doc.page })], ["custom", t("Bestimmte Seiten")]]} />
          {range === "custom" && <input className={cn(input, "mt-2")} placeholder={t("z. B. 1-3, 6, 9-")} value={pages} onChange={(e) => setPages(e.target.value)} />}
        </Row>
        <Row label={t("Exemplare")}>
          <input type="number" min={1} max={999} className={input} value={copies} onChange={(e) => setCopies(Math.max(1, Number(e.target.value) || 1))} />
        </Row>
        <Row label={t("Größe")}>
          <Choice
            value={layout}
            onChange={setLayout}
            options={[["fit", t("An Papier anpassen")], ["actual", t("Tatsächliche Größe")], ["shrink", t("Übergroße Seiten verkleinern")], ["multiple", t("Mehrere Seiten pro Blatt")], ["booklet", t("Broschüre")]]}
          />
          {layout === "multiple" && (
            <select className={cn(input, "mt-2")} value={perSheet} onChange={(e) => setPerSheet(Number(e.target.value))}>
              {[2, 4, 6, 9, 16].map((n) => (
                <option key={n} value={n}>
                  {t("{n} Seiten pro Blatt", { n })}
                </option>
              ))}
            </select>
          )}
        </Row>
        {twoSided && (
          <Row label={t("Beidseitig")}>
            <Choice value={duplex} onChange={setDuplex} options={[["off", t("Nein")], ["long-edge", t("Ja, an der langen Kante wenden")], ["short-edge", t("Ja, an der kurzen Kante wenden")]]} />
          </Row>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="accent-brand" checked={grayscale} onChange={(e) => setGrayscale(e.target.checked)} /> {t("In Graustufen drucken")}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="accent-brand" checked={withComments} onChange={(e) => setWithComments(e.target.checked)} /> {t("Kommentare und Markierungen mitdrucken")}
        </label>
      </div>
    </Modal>
  );
}

function ProtectDialog({ doc, onClose }: { doc: OpenDoc; onClose: () => void }) {
  const { edit, save, inform } = useDocs();
  const info = useToolData<{ security: { protected: boolean } }>(doc.id, doc.revision, "doc_info", {});
  const [openPw, setOpenPw] = useState("");
  const [openPw2, setOpenPw2] = useState("");
  const [restrict, setRestrict] = useState(false);
  const [permPw, setPermPw] = useState("");
  const [printing, setPrinting] = useState<"high" | "low" | "none">("high");
  const [changes, setChanges] = useState<"none" | "pages" | "fill-sign" | "comment-fill-sign" | "any-except-extract">("none");
  const [copy, setCopy] = useState(false);
  const mismatch = openPw !== openPw2;
  const ready = (openPw || (restrict && permPw)) && !mismatch && (!restrict || permPw);

  const apply = async () => {
    const args: Record<string, unknown> = {};
    if (openPw) args.open_password = openPw;
    if (restrict) Object.assign(args, { permissions_password: permPw, printing, changes, copy });
    if ((await edit(doc.id, "doc_protect", args)) && (await save(doc.id, true))) {
      inform(t("Der Schutz wurde gespeichert."));
      onClose();
    }
  };
  const remove = async () => {
    if ((await edit(doc.id, "doc_unprotect", {})) && (await save(doc.id, true))) {
      inform(t("Die Sicherheit wurde entfernt."));
      onClose();
    }
  };

  return (
    <Modal
      title={t("Mit Passwort schützen")}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t("Abbrechen")}</Button>
          <Button variant="primary" disabled={!ready} onClick={() => void apply()}>
            {t("Schützen und speichern…")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {info?.security.protected && (
          <div className="flex items-center gap-3 rounded-md bg-brand-soft px-3 py-2.5 text-sm">
            <Lock size={16} className="shrink-0 text-brand" />
            <span className="flex-1">{t("Dieses PDF ist geschützt. Du kannst das Passwort und alle Einschränkungen entfernen; gespeichert wird als neue Datei.")}</span>
            <Button className="shrink-0 text-danger" onClick={() => void remove()}>
              <LockOpen size={15} /> {t("Passwort entfernen…")}
            </Button>
          </div>
        )}
        <p className="text-sm text-muted">{t("Verschlüsselt mit AES-256. Gespeichert wird als neue Datei, damit das Original erhalten bleibt.")}</p>
        <Row label={t("Passwort zum Öffnen")} hint={t("Leer lassen, wenn jeder das PDF öffnen darf.")}>
          <input type="password" className={input} value={openPw} onChange={(e) => setOpenPw(e.target.value)} autoComplete="new-password" />
        </Row>
        {openPw && (
          <Row label={tc("password", "Wiederholen")}>
            <input type="password" className={cn(input, mismatch && openPw2 && "border-danger")} value={openPw2} onChange={(e) => setOpenPw2(e.target.value)} autoComplete="new-password" />
          </Row>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="accent-brand" checked={restrict} onChange={(e) => setRestrict(e.target.checked)} /> {t("Drucken und Bearbeiten einschränken")}
        </label>
        {restrict && (
          <>
            <Row label={t("Rechte-Passwort")} hint={t("Wird gebraucht, um die Einschränkungen später zu ändern.")}>
              <input type="password" className={input} value={permPw} onChange={(e) => setPermPw(e.target.value)} autoComplete="new-password" />
            </Row>
            <Row label={t("Drucken")}>
              <Choice value={printing} onChange={setPrinting} options={[["high", t("Erlaubt")], ["low", t("Nur niedrige Auflösung")], ["none", t("Nicht erlaubt")]]} />
            </Row>
            <Row label={t("Änderungen")}>
              <Choice
                value={changes}
                onChange={setChanges}
                options={[
                  ["none", t("Keine")],
                  ["pages", t("Seiten einfügen, löschen, drehen")],
                  ["fill-sign", t("Formulare ausfüllen und unterschreiben")],
                  ["comment-fill-sign", t("Kommentieren, ausfüllen und unterschreiben")],
                  ["any-except-extract", t("Alles außer Seiten herauslösen")],
                ]}
              />
            </Row>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="accent-brand" checked={copy} onChange={(e) => setCopy(e.target.checked)} /> {t("Kopieren von Text und Bildern erlauben")}
            </label>
          </>
        )}
      </div>
    </Modal>
  );
}

function CompressDialog({ doc, onClose }: { doc: OpenDoc; onClose: () => void }) {
  const { task, open } = useDocs();
  const [result, setResult] = useState<{ path: string; before?: number; after?: number } | null>(null);
  const run = async () => {
    const picked = await saveDialog({ defaultPath: `${folderOf(doc) ? `${folderOf(doc)}\\` : ""}${t("{name} (verkleinert)", { name: base(doc) })}.pdf`, filters: [{ name: t("PDF-Dokument"), extensions: ["pdf"] }] });
    if (!picked) return;
    const path = withExt(picked, "pdf");
    const r = await task(() => tool<Record<string, unknown>>("doc_reduce", { doc: doc.id, path }));
    if (r) setResult({ path, before: Number(r.original_bytes ?? r.before ?? 0) || undefined, after: Number(r.bytes ?? r.after ?? 0) || undefined });
  };
  const mb = (b?: number) => (b ? `${(b / 1024 / 1024).toFixed(2)} MB` : "–");
  return (
    <Modal
      title={t("Dateigröße verkleinern")}
      onClose={onClose}
      footer={
        result ? (
          <>
            <Button onClick={onClose}>{t("Schließen")}</Button>
            <Button variant="primary" onClick={() => void open([result.path]).then(onClose)}>
              {t("Verkleinerte Datei öffnen")}
            </Button>
          </>
        ) : (
          <>
            <Button onClick={onClose}>{t("Abbrechen")}</Button>
            <Button variant="primary" onClick={() => void run()}>
              {t("Verkleinern und speichern…")}
            </Button>
          </>
        )
      }
    >
      {result ? (
        <p className="text-sm">
          {t("Gespeichert als „{name}“.", { name: result.path.split(/[\\/]/).pop() ?? "" })} {result.before && result.after ? t("Vorher {before}, jetzt {after}.", { before: mb(result.before), after: mb(result.after) }) : ""}
        </p>
      ) : (
        <p className="text-sm text-muted">
          {t("Bilder werden auf 150 ppi verkleinert und komprimiert, doppelte Schriften und Bilder zusammengelegt und Ungenutztes entfernt. Das Ergebnis wird als neue Datei gespeichert.")}
        </p>
      )}
    </Modal>
  );
}

type OcrStatus = { available: boolean; engines: { id: string; available: boolean }[]; languages: { code: string; name: string }[] };

const LANGUAGE_NAMES: Record<string, string> = { de: "Deutsch", en: "Englisch", fr: "Französisch", es: "Spanisch", it: "Italienisch", nl: "Niederländisch", pl: "Polnisch", pt: "Portugiesisch", tr: "Türkisch" };

function OcrDialog({ doc, onClose }: { doc: OpenDoc; onClose: () => void }) {
  const { edit, inform } = useDocs();
  const status = useToolData<OcrStatus>(0, 0, "ocr_status", {});
  const tesseract = status?.engines.some((e) => e.id === "tesseract" && e.available) ?? false;
  const codes = (status?.languages ?? []).map((l) => l.code);
  const [language, setLanguage] = useState("");
  const [range, setRange] = useState<"all" | "current">("all");
  const [deskew, setDeskew] = useState(true);
  const [rotate, setRotate] = useState(true);
  const [running, setRunning] = useState(false);
  const [nothing, setNothing] = useState(false);
  useEffect(() => {
    if (language || !codes.length) return;
    setLanguage(codes.includes("de") && codes.includes("en") ? "de+en" : codes.includes("de") ? "de" : (codes[0] ?? ""));
  }, [codes, language]);

  const options: [string, string][] = [
    ...(codes.includes("de") && codes.includes("en") ? ([["de+en", t("Deutsch und Englisch")]] as [string, string][]) : []),
    ...(status?.languages ?? []).map((l): [string, string] => [l.code, LANGUAGE_NAMES[l.code] ? t(LANGUAGE_NAMES[l.code] ?? l.name) : l.name]),
  ];
  const run = async () => {
    setRunning(true);
    setNothing(false);
    const r = await edit<{ words?: number; pages?: { skipped?: string }[] }>(doc.id, "ocr_recognize", {
      language,
      deskew,
      auto_rotate: rotate,
      ...(tesseract ? { engine: "auto" } : {}),
      ...(range === "current" ? { pages: [doc.page] } : {}),
    }).finally(() => setRunning(false));
    if (!r) return;
    // Pages that already hold text are left alone: say so instead of reporting success.
    if (!r.words && (r.pages ?? []).every((p) => p.skipped)) {
      setNothing(true);
      return;
    }
    inform(t("Text wurde erkannt: {n} Wörter. Das PDF ist jetzt durchsuchbar und der Text lässt sich markieren.", { n: r.words ?? 0 }));
    onClose();
  };
  return (
    <Modal
      title={t("Text erkennen (OCR)")}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t("Abbrechen")}</Button>
          <Button variant="primary" disabled={!status?.available || !language || running} onClick={() => void run()}>
            {running && <Loader2 size={15} className="animate-spin" />} {running ? t("Erkenne Text …") : t("Text erkennen")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted">{t("Macht eingescannte Seiten durchsuchbar: Der erkannte Text wird unsichtbar über das Bild gelegt, das Aussehen bleibt gleich.")}</p>
        {nothing && (
          <p className="rounded-md bg-brand-soft px-3 py-2 text-sm">
            {t("Nichts zu tun: Diese Seiten enthalten schon echten Text, den du markieren und durchsuchen kannst. Die Texterkennung braucht es nur für eingescannte Seiten oder Fotos.")}
          </p>
        )}
        {status && !status.available && <p className="rounded-md bg-[color-mix(in_srgb,var(--color-danger)_10%,var(--color-surface))] px-3 py-2 text-sm text-danger">{t("Die Texterkennung ist nicht installiert. Installiere xypdf neu.")}</p>}
        <Row label={t("Sprache")}>
          <Choice value={language} onChange={setLanguage} options={options.length ? options : [["", "…"]]} />
        </Row>
        {status && !tesseract && (
          <div className="rounded-md bg-brand-soft px-3 py-2 text-sm">
            <p>{t("Die eingebaute Erkennung liest lateinische Buchstaben ohne Umlaute (ä, ö, ü, ß). Für deutsche Texte in voller Qualität installiere das kostenlose Tesseract und wähle dabei das deutsche Sprachpaket aus. xypdf findet es dann automatisch.")}</p>
            <button type="button" className="mt-1 text-brand hover:underline" onClick={() => void openUrl("https://github.com/UB-Mannheim/tesseract/releases/latest")}>
              {t("Tesseract herunterladen")}
            </button>
          </div>
        )}
        <Row label={t("Seiten")}>
          <Choice value={range} onChange={setRange} options={[["all", t("Alle Seiten")], ["current", t("Aktuelle Seite ({page})", { page: doc.page })]]} />
        </Row>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="accent-brand" checked={deskew} onChange={(e) => setDeskew(e.target.checked)} /> {t("Schräge Seiten gerade ausrichten")}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="accent-brand" checked={rotate} onChange={(e) => setRotate(e.target.checked)} /> {t("Gedrehte Seiten automatisch aufrichten")}
        </label>
      </div>
    </Modal>
  );
}

type ExportFormat = "docx" | "pptx" | "html" | "rtf" | "md" | "txt" | "png" | "jpeg";
function ExportDialog({ doc, onClose }: { doc: OpenDoc; onClose: () => void }) {
  const { task, inform } = useDocs();
  const [format, setFormat] = useState<ExportFormat>("docx");
  const [dpi, setDpi] = useState(150);
  const run = async () => {
    if (format === "png" || format === "jpeg") {
      const folder = await openDialog({ directory: true, defaultPath: folderOf(doc) });
      if (typeof folder !== "string") return;
      const ok = await task(() => tool("doc_export_images", { doc: doc.id, folder, format, dpi }));
      if (ok) {
        inform(t("Die Seiten wurden als {format} gespeichert.", { format: format.toUpperCase() }));
        void openPath(folder);
        onClose();
      }
      return;
    }
    const names: Record<string, string> = { docx: t("Word-Dokument"), pptx: t("PowerPoint-Präsentation"), html: t("Webseite"), rtf: t("RTF-Dokument"), md: "Markdown", txt: t("Textdatei") };
    const picked = await saveDialog({ defaultPath: `${base(doc)}.${format}`, filters: [{ name: names[format] ?? format, extensions: [format] }] });
    if (!picked) return;
    const path = withExt(picked, format);
    const ok = await task(() => (format === "txt" ? tool("doc_export_text", { doc: doc.id, path }) : tool("doc_export_office", { doc: doc.id, path })));
    if (ok) {
      inform(t("Exportiert: {name}", { name: path.split(/[\\/]/).pop() ?? "" }));
      void openPath(path);
      onClose();
    }
  };
  return (
    <Modal
      title={t("PDF exportieren")}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t("Abbrechen")}</Button>
          <Button variant="primary" onClick={() => void run()}>
            {t("Exportieren…")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Row label={t("Format")}>
          <Choice
            value={format}
            onChange={setFormat}
            options={[
              ["docx", "Microsoft Word (.docx)"],
              ["pptx", "Microsoft PowerPoint (.pptx)"],
              ["html", t("Webseite (.html)")],
              ["rtf", "Rich Text (.rtf)"],
              ["md", "Markdown (.md)"],
              ["txt", t("Nur Text (.txt)")],
              ["png", t("Bilder (PNG, eine Datei pro Seite)")],
              ["jpeg", t("Bilder (JPEG, eine Datei pro Seite)")],
            ]}
          />
        </Row>
        {(format === "png" || format === "jpeg") && (
          <Row label={t("Auflösung")}>
            <Choice value={String(dpi)} onChange={(v) => setDpi(Number(v))} options={[["72", t("72 dpi (Bildschirm)")], ["150", "150 dpi"], ["300", t("300 dpi (Druck)")], ["600", "600 dpi"]]} />
          </Row>
        )}
      </div>
    </Modal>
  );
}

function SignDialog({ doc, onClose }: { doc: OpenDoc; onClose: () => void }) {
  const { task, open } = useDocs();
  const ids = useToolData<{ ids: { id: string; certificate: { name: string; issuer: string; valid_to: string; self_signed: boolean } }[] }>(0, 0, "sign_windows_ids", {});
  const [id, setId] = useState("");
  const [file, setFile] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [reason, setReason] = useState("");
  const [location, setLocation] = useState("");
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    if (!id && !file && ids?.ids[0]) setId(ids.ids[0].id);
  }, [ids, id, file]);
  const page = doc.pages[doc.page - 1];

  const sign = async () => {
    const picked = await saveDialog({ defaultPath: `${t("{name} (signiert)", { name: base(doc) })}.pdf`, filters: [{ name: t("PDF-Dokument"), extensions: ["pdf"] }] });
    if (!picked) return;
    const out = withExt(picked, "pdf");
    const args: Record<string, unknown> = { doc: doc.id, id: file ?? id, out };
    if (file && password) args.password = password;
    if (reason) args.reason = reason;
    if (location) args.location = location;
    if (visible && page) {
      args.page = doc.page;
      args.rect = [Math.max(20, page.width - 240), Math.max(20, page.height - 100), page.width - 20, page.height - 30];
    }
    const ok = await task(() => tool("sign_document", args));
    if (ok) {
      onClose();
      await open([out]);
    }
  };
  return (
    <Modal
      title={t("Digital signieren")}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t("Abbrechen")}</Button>
          <Button variant="primary" disabled={!id && !file} onClick={() => void sign()}>
            {t("Signieren und speichern…")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted">{t("Eine digitale Signatur mit Zertifikat beweist, wer unterschrieben hat und dass das Dokument danach nicht verändert wurde.")}</p>
        <Row label={t("Digitale ID")}>
          <select
            className={input}
            value={file ? "__file" : id}
            onChange={async (e) => {
              if (e.target.value === "__file") {
                const p = await openDialog({ filters: [{ name: t("Digitale ID"), extensions: ["pfx", "p12"] }] });
                if (typeof p === "string") setFile(p);
              } else {
                setFile(null);
                setId(e.target.value);
              }
            }}
          >
            {(ids?.ids ?? []).map((i) => (
              <option key={i.id} value={i.id}>
                {i.certificate.name} {t("(gültig bis {date})", { date: i.certificate.valid_to.slice(0, 10) })}
              </option>
            ))}
            <option value="__file">{file ? t("Datei: {name}", { name: file.split(/[\\/]/).pop() ?? "" }) : t("Aus Datei (.pfx/.p12) …")}</option>
          </select>
        </Row>
        {file && (
          <Row label={t("Passwort der ID")}>
            <input type="password" className={input} value={password} onChange={(e) => setPassword(e.target.value)} />
          </Row>
        )}
        <Row label={t("Grund")}>
          <input className={input} value={reason} placeholder={t("z. B. Ich stimme zu")} onChange={(e) => setReason(e.target.value)} />
        </Row>
        <Row label={t("Ort")}>
          <input className={input} value={location} onChange={(e) => setLocation(e.target.value)} />
        </Row>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="accent-brand" checked={visible} onChange={(e) => setVisible(e.target.checked)} /> {t("Sichtbare Signatur unten rechts auf Seite {page}", { page: doc.page })}
        </label>
      </div>
    </Modal>
  );
}

function PropertiesDialog({ doc, onClose }: { doc: OpenDoc; onClose: () => void }) {
  const { edit } = useDocs();
  const info = useToolData<Record<string, unknown>>(doc.id, doc.revision, "doc_info", {});
  const [values, setValues] = useState<Record<string, string>>({});
  useEffect(() => {
    if (info) setValues({ Title: String(info.title ?? ""), Author: String(info.author ?? ""), Subject: String(info.subject ?? ""), Keywords: String(info.keywords ?? "") });
  }, [info]);
  const apply = async () => {
    for (const key of ["Title", "Author", "Subject", "Keywords"]) {
      const before = String(info?.[key.toLowerCase()] ?? "");
      if ((values[key] ?? "") !== before) await edit(doc.id, "doc_set_info", { key, value: values[key] ?? "" });
    }
    onClose();
  };
  const facts: [string, string][] = info
    ? [
        [t("Datei"), doc.path ?? doc.name],
        [t("Seiten"), String(doc.pages.length)],
        [t("Seitengröße"), doc.pages[0] ? `${Math.round((doc.pages[0].width / 72) * 25.4)} × ${Math.round((doc.pages[0].height / 72) * 25.4)} mm` : "–"],
        [t("Dateigröße"), info.file_size ? `${(Number(info.file_size) / 1024).toFixed(0)} KB` : "–"],
        [t("PDF-Version"), String(info.pdf_version ?? "–")],
        [t("Erstellt mit"), String(info.creator ?? "–")],
        [t("PDF erzeugt von"), String(info.producer ?? "–")],
        [t("Geschützt"), (info.security as { protected?: boolean })?.protected ? t("Ja") : t("Nein")],
        [t("Getaggt (barrierefrei)"), info.tagged ? t("Ja") : t("Nein")],
      ]
    : [];
  const labels: Record<string, string> = { Title: t("Titel"), Author: t("Autor"), Subject: t("Thema"), Keywords: t("Stichwörter") };
  return (
    <Modal
      title={t("Dokumenteigenschaften")}
      wide
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t("Abbrechen")}</Button>
          <Button variant="primary" onClick={() => void apply()}>
            {t("Übernehmen")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {Object.entries(labels).map(([k, l]) => (
          <Row key={k} label={l}>
            <input className={input} value={values[k] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [k]: e.target.value }))} />
          </Row>
        ))}
        <div className="mt-2 grid grid-cols-[150px_1fr] gap-x-3 gap-y-1.5 border-t border-line pt-3 text-sm">
          {facts.map(([k, v]) => (
            <div key={k} className="contents">
              <span className="text-muted">{k}</span>
              <span className="break-all select-text">{k === t("Datei") ? displayPath(v) : v}</span>
            </div>
          ))}
        </div>
        {doc.path && (
          <Button className="self-start" onClick={() => void openPath(folderOf(doc) ?? "")}>
            <FolderOpen size={15} /> {t("Speicherort öffnen")}
          </Button>
        )}
      </div>
    </Modal>
  );
}

type DesignTab = "watermark" | "header" | "background";
const TOKENS: [string, string][] = [
  ["<<1>>", t("Seitenzahl")],
  [t("Seite <<1>> von <<n>>"), t("Seite x von y")],
  ["<<1/n>>", "x/y"],
  ["<<dd.mm.yyyy>>", t("Datum (TT.MM.JJJJ)")],
];

/** Page design: a watermark, a header and footer (page numbers, dates), a background. */
function DesignDialog({ doc, onClose }: { doc: OpenDoc; onClose: () => void }) {
  const { edit, inform } = useDocs();
  const [tab, setTab] = useState<DesignTab>("watermark");
  const [range, setRange] = useState<"all" | "current">("all");
  // Watermark
  const [wmText, setWmText] = useState(t("ENTWURF"));
  const [wmImage, setWmImage] = useState<string | null>(null);
  const [wmColor, setWmColor] = useState("#999999");
  const [wmOpacity, setWmOpacity] = useState(0.3);
  const [wmRotation, setWmRotation] = useState(45);
  const [wmBehind, setWmBehind] = useState(false);
  // Header & footer
  const [hf, setHf] = useState<Record<string, string>>({ footer_center: t("Seite <<1>> von <<n>>") });
  const [hfSize, setHfSize] = useState(10);
  const [focus, setFocus] = useState("footer_center");
  // Background
  const [bgColor, setBgColor] = useState("#FFF8E1");
  const [bgOpacity, setBgOpacity] = useState(1);
  const pages = range === "current" ? { pages: [doc.page] } : {};

  const apply = async () => {
    let ok: unknown = null;
    if (tab === "watermark") {
      ok = await edit(doc.id, "doc_watermark", {
        ...(wmImage ? { file: wmImage } : { text: wmText, color: wmColor }),
        opacity: wmOpacity,
        rotation: wmRotation,
        behind: wmBehind,
        ...pages,
      });
    } else if (tab === "header") {
      const boxes = Object.fromEntries(Object.entries(hf).filter(([, v]) => v.trim()));
      if (!Object.keys(boxes).length) return;
      ok = await edit(doc.id, "doc_header_footer", { ...boxes, font_size: hfSize, ...pages });
    } else {
      ok = await edit(doc.id, "doc_background", { color: bgColor, opacity: bgOpacity, ...pages });
    }
    if (ok) {
      inform(t("Hinzugefügt. Mit „Rückgängig“ lässt es sich wieder entfernen."));
      onClose();
    }
  };

  const box = (key: string, label: string) => (
    <label className="flex flex-col gap-1 text-xs text-muted">
      {label}
      <input className={cn(input, "text-ink", focus === key && "border-brand")} value={hf[key] ?? ""} onFocus={() => setFocus(key)} onChange={(e) => setHf((h) => ({ ...h, [key]: e.target.value }))} />
    </label>
  );
  const tabs: [DesignTab, string][] = [
    ["watermark", t("Wasserzeichen")],
    ["header", t("Kopf- & Fußzeile")],
    ["background", t("Hintergrund")],
  ];
  return (
    <Modal
      title={t("Seitengestaltung")}
      wide
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t("Abbrechen")}</Button>
          <Button variant="primary" onClick={() => void apply()}>
            {t("Hinzufügen")}
          </Button>
        </>
      }
    >
      <div className="mb-4 flex gap-1 rounded-lg bg-panel p-1">
        {tabs.map(([id, l]) => (
          <button key={id} type="button" onClick={() => setTab(id)} className={cn("flex-1 rounded-md py-1.5 text-sm", tab === id ? "bg-surface font-medium shadow" : "text-muted hover:text-ink")}>
            {l}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-3">
        {tab === "watermark" && (
          <>
            <Row label={t("Text")}>
              <input className={input} value={wmText} disabled={wmImage !== null} onChange={(e) => setWmText(e.target.value)} />
            </Row>
            <Row label={t("oder Bild")}>
              <div className="flex gap-2">
                <span className="min-w-0 flex-1 truncate rounded-md border border-line bg-panel px-2.5 py-2">{wmImage ? wmImage.split(/[\\/]/).pop() : t("Kein Bild")}</span>
                {wmImage ? (
                  <Button onClick={() => setWmImage(null)}>{t("Entfernen")}</Button>
                ) : (
                  <Button
                    onClick={async () => {
                      const p = await openDialog({ filters: [{ name: t("Bilder oder PDF"), extensions: ["png", "jpg", "jpeg", "pdf"] }] });
                      if (typeof p === "string") setWmImage(p);
                    }}
                  >
                    {t("Wählen …")}
                  </Button>
                )}
              </div>
            </Row>
            {!wmImage && (
              <Row label={t("Farbe")}>
                <input type="color" value={wmColor} onChange={(e) => setWmColor(e.target.value)} className="h-9 w-14 cursor-pointer rounded border border-line bg-surface p-1" />
              </Row>
            )}
            <Row label={t("Deckkraft {n} %", { n: Math.round(wmOpacity * 100) })}>
              <input type="range" min={5} max={100} value={Math.round(wmOpacity * 100)} onChange={(e) => setWmOpacity(Number(e.target.value) / 100)} className="w-full accent-brand" />
            </Row>
            <Row label={t("Drehung")}>
              <Choice value={String(wmRotation)} onChange={(v) => setWmRotation(Number(v))} options={[["0", t("Waagerecht")], ["45", t("45° schräg")], ["90", t("Senkrecht")], ["-45", t("−45° schräg")]]} />
            </Row>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="accent-brand" checked={wmBehind} onChange={(e) => setWmBehind(e.target.checked)} /> {t("Hinter dem Seiteninhalt")}
            </label>
          </>
        )}
        {tab === "header" && (
          <>
            <div className="grid grid-cols-3 gap-2">
              {box("header_left", t("Kopfzeile links"))}
              {box("header_center", t("Kopfzeile Mitte"))}
              {box("header_right", t("Kopfzeile rechts"))}
              {box("footer_left", t("Fußzeile links"))}
              {box("footer_center", t("Fußzeile Mitte"))}
              {box("footer_right", t("Fußzeile rechts"))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-sm">
              <span className="text-muted">{t("Einfügen:")}</span>
              {TOKENS.map(([token, label]) => (
                <Button key={token} className="h-7 px-2 text-xs" onClick={() => setHf((h) => ({ ...h, [focus]: `${h[focus] ?? ""}${h[focus] ? " " : ""}${token}` }))}>
                  {label}
                </Button>
              ))}
            </div>
            <Row label={t("Schriftgröße")}>
              <Choice value={String(hfSize)} onChange={(v) => setHfSize(Number(v))} options={[["8", "8 pt"], ["9", "9 pt"], ["10", "10 pt"], ["11", "11 pt"], ["12", "12 pt"], ["14", "14 pt"]]} />
            </Row>
          </>
        )}
        {tab === "background" && (
          <>
            <Row label={t("Farbe")}>
              <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} className="h-9 w-14 cursor-pointer rounded border border-line bg-surface p-1" />
            </Row>
            <Row label={t("Deckkraft {n} %", { n: Math.round(bgOpacity * 100) })}>
              <input type="range" min={5} max={100} value={Math.round(bgOpacity * 100)} onChange={(e) => setBgOpacity(Number(e.target.value) / 100)} className="w-full accent-brand" />
            </Row>
          </>
        )}
        <Row label={t("Seiten")}>
          <Choice value={range} onChange={setRange} options={[["all", t("Alle Seiten")], ["current", t("Nur Seite {page}", { page: doc.page })]]} />
        </Row>
      </div>
    </Modal>
  );
}

type Change = { kind: "inserted" | "deleted" | "replaced"; old: { page: number | null; text: string }; new: { page: number | null; text: string } };

/** Compare this document with an older version: the text changes, each with a jump to its page. */
function CompareDialog({ doc, onClose }: { doc: OpenDoc; onClose: () => void }) {
  const { task, update } = useDocs();
  const [result, setResult] = useState<{ changes: Change[]; inserted: number; deleted: number; replaced: number; identical: boolean; older: string } | null>(null);
  const pick = async () => {
    const picked = await openDialog({ filters: [{ name: t("PDF-Dokument"), extensions: ["pdf"] }], defaultPath: folderOf(doc) });
    if (typeof picked !== "string") return;
    const r = await task(async () => {
      const older = await tool<{ doc: number }>("doc_open", { path: picked });
      try {
        return await tool<{ changes: Change[]; inserted: number; deleted: number; replaced: number; identical: boolean }>("doc_compare", { doc: doc.id, other: older.doc, limit: 2000 });
      } finally {
        await tool("doc_close", { doc: older.doc, discard_changes: true });
      }
    });
    if (r) setResult({ ...r, older: picked.split(/[\\/]/).pop() ?? picked });
  };
  const kind = { inserted: [t("Eingefügt"), "text-[#15803d]"], deleted: [t("Gelöscht"), "text-danger"], replaced: [t("Geändert"), "text-[#b45309]"] } as const;
  return (
    <Modal
      title={t("Dateien vergleichen")}
      wide
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t("Schließen")}</Button>
          <Button variant="primary" onClick={() => void pick()}>
            {result ? t("Andere Version wählen …") : t("Ältere Version wählen …")}
          </Button>
        </>
      }
    >
      {!result ? (
        <p className="text-sm text-muted">{t("Wähle die ältere Fassung von „{name}“. xypdf zeigt dir, welcher Text eingefügt, gelöscht oder geändert wurde.", { name: doc.name })}</p>
      ) : result.identical ? (
        <p className="text-sm">{t("Kein Unterschied im Text zu „{name}“.", { name: result.older })}</p>
      ) : (
        <div className="flex flex-col gap-2 text-sm">
          <p className="text-muted">
            {t("Verglichen mit „{name}“: {inserted} eingefügt, {deleted} gelöscht, {replaced} geändert.", { name: result.older, inserted: result.inserted, deleted: result.deleted, replaced: result.replaced })}
          </p>
          <div className="max-h-[50vh] overflow-y-auto rounded-md border border-line">
            {result.changes.map((c, i) => {
              const [label, color] = kind[c.kind] ?? [t("Änderung"), ""];
              const page = c.new.page ?? c.old.page;
              return (
                <button
                  // biome-ignore lint/suspicious/noArrayIndexKey: changes keep their order
                  key={i}
                  type="button"
                  className="block w-full border-b border-line px-3 py-2 text-left last:border-b-0 hover:bg-panel"
                  onClick={() => {
                    if (page) update(doc.id, { scrollTo: page });
                    onClose();
                  }}
                >
                  <span className={cn("mr-2 text-xs font-semibold", color)}>{label}</span>
                  {page && <span className="text-xs text-muted">{t("Seite {page}", { page })}</span>}
                  {c.old.text && c.kind !== "inserted" && <span className="block text-danger line-through">{c.old.text.slice(0, 300)}</span>}
                  {c.new.text && c.kind !== "deleted" && <span className="block">{c.new.text.slice(0, 300)}</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </Modal>
  );
}

const SHORTCUTS: [string, [string, string][]][] = [
  [
    t("Datei"),
    [
      [t("Strg O"), t("Öffnen")],
      [t("Strg S"), t("Speichern")],
      [t("Strg Umschalt S"), t("Speichern unter")],
      [t("Strg P"), t("Drucken")],
      [t("Strg W"), t("Tab schließen")],
      [t("Strg Tab"), t("Nächster Tab")],
    ],
  ],
  [
    t("Bearbeiten"),
    [
      [t("Strg Z"), t("Rückgängig")],
      [t("Strg Y"), t("Wiederholen")],
      [t("Strg C"), t("Markierten Text kopieren")],
      [t("Strg F"), t("Suchen")],
      [t("Enter / Umschalt Enter"), t("Nächster / vorheriger Treffer")],
    ],
  ],
  [
    t("Ansicht"),
    [
      [t("Strg + / Strg −"), t("Vergrößern / Verkleinern")],
      [t("Strg Mausrad"), t("Zoomen")],
      [t("Strg 0"), t("Breite anpassen")],
      [t("Strg 9"), t("Ganze Seite")],
      [t("Strg Pos1 / Strg Ende"), t("Erste / letzte Seite")],
      [t("F11"), t("Vollbild")],
      [t("Alt ← / Alt →, Maustasten 4/5"), t("Zurück / Vor")],
    ],
  ],
  [
    t("Seiten organisieren"),
    [
      [t("Strg A"), t("Alle Seiten auswählen")],
      [t("Entf"), t("Ausgewählte löschen")],
      [t("Strg ← / Strg →"), t("Nach links / rechts drehen")],
      [t("Esc"), t("Auswahl aufheben")],
    ],
  ],
];

function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal title={t("Tastenkürzel")} wide onClose={onClose}>
      <div className="grid grid-cols-2 gap-x-8 gap-y-4">
        {SHORTCUTS.map(([group, keys]) => (
          <section key={group}>
            <h3 className="mb-1.5 text-sm font-semibold">{group}</h3>
            {keys.map(([k, what]) => (
              <div key={k} className="flex items-center justify-between gap-3 py-0.5 text-sm">
                <span className="text-muted">{what}</span>
                <kbd className="rounded border border-line bg-panel px-1.5 py-0.5 font-sans text-xs whitespace-nowrap">{k}</kbd>
              </div>
            ))}
          </section>
        ))}
      </div>
    </Modal>
  );
}
