import { useState } from "react";
import { authorArgs } from "@/lib/author";
import { t } from "@/lib/i18n";
import { type OpenDoc, useDocs } from "@/lib/store";
import { Modal } from "./Modal";
import { Button } from "./ui";

const PATTERNS: [string, string][] = [
  ["email", t("E-Mail-Adressen")],
  ["phone", t("Telefonnummern")],
  ["iban", t("IBANs")],
  ["credit-card", t("Kreditkartennummern")],
  ["date", t("Datumsangaben")],
  ["ssn", t("US-Sozialversicherungsnummern")],
];

/** Search & Redact: words or phrases, or kinds of personal data, marked on every page. */
export function RedactSearch({ doc, onClose }: { doc: OpenDoc; onClose: () => void }) {
  const { edit, inform } = useDocs();
  const [words, setWords] = useState("");
  const [patterns, setPatterns] = useState<string[]>([]);
  const [wholeWords, setWholeWords] = useState(true);
  const [caseSensitive, setCaseSensitive] = useState(false);
  const list = words
    .split(/\n/)
    .map((w) => w.trim())
    .filter(Boolean);

  const mark = async () => {
    let total = 0;
    if (list.length) {
      const r = await edit<{ marked?: number; count?: number }>(doc.id, "redact_mark", { words: list, whole_words: wholeWords, case_sensitive: caseSensitive, ...authorArgs() });
      total += Number(r?.marked ?? r?.count ?? 0);
    }
    for (const pattern of patterns) {
      const r = await edit<{ marked?: number; count?: number }>(doc.id, "redact_mark", { pattern, ...authorArgs() });
      total += Number(r?.marked ?? r?.count ?? 0);
    }
    inform(
      total === 1
        ? t("1 Stelle zum Schwärzen markiert. Prüfe sie und klicke dann auf „Schwärzung anwenden“.")
        : total
          ? t("{n} Stellen zum Schwärzen markiert. Prüfe sie und klicke dann auf „Schwärzung anwenden“.", { n: total })
          : t("Zum Schwärzen markiert. Prüfe die roten Markierungen und klicke dann auf „Schwärzung anwenden“."),
    );
    onClose();
  };

  return (
    <Modal
      title={t("Suchen und schwärzen")}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t("Abbrechen")}</Button>
          <Button variant="primary" disabled={!list.length && !patterns.length} onClick={() => void mark()}>
            {t("Markieren")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 text-sm">
        <label className="flex flex-col gap-1">
          {t("Wörter oder Sätze (einer pro Zeile)")}
          <textarea
            autoFocus
            value={words}
            onChange={(e) => setWords(e.target.value)}
            className="h-24 rounded-md border border-line bg-surface p-2 outline-none focus:border-brand"
            placeholder={t("Max Mustermann\nMusterstraße 1")}
          />
        </label>
        <div className="flex gap-4">
          <label className="flex items-center gap-2">
            <input type="checkbox" className="accent-brand" checked={wholeWords} onChange={(e) => setWholeWords(e.target.checked)} /> {t("Nur ganze Wörter")}
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="accent-brand" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} /> {t("Groß-/Kleinschreibung beachten")}
          </label>
        </div>
        <div>
          <div className="mb-1">{t("Persönliche Daten finden")}</div>
          <div className="grid grid-cols-2 gap-1.5">
            {PATTERNS.map(([id, label]) => (
              <label key={id} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="accent-brand"
                  checked={patterns.includes(id)}
                  onChange={(e) => setPatterns((p) => (e.target.checked ? [...p, id] : p.filter((x) => x !== id)))}
                />
                {label}
              </label>
            ))}
          </div>
        </div>
        <p className="text-xs text-muted">{t("Markiert wird nur, entfernt erst mit „Schwärzung anwenden“. So kannst du die Treffer vorher prüfen.")}</p>
      </div>
    </Modal>
  );
}
