import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";
import { useState } from "react";
import { tool } from "@/lib/engine";
import { t } from "@/lib/i18n";
import { useToolData } from "@/lib/pageData";
import { type OpenDoc, useDocs } from "@/lib/store";
import { Modal } from "./Modal";
import { Button, cn } from "./ui";

type Signature = {
  signer: string | null;
  field: string;
  page: number | null;
  date: string | null;
  reason: string | null;
  location: string | null;
  status: "valid" | "invalid" | "unknown" | string;
  signed: boolean;
  details: string[];
  certificate: { name: string; issuer: string; valid_from: string; valid_to: string } | null;
  algorithm: string | null;
  timestamp: boolean;
};

const DETAILS: [RegExp, string][] = [
  [/has not been modified since this signature was applied/i, t("Das Dokument wurde seit dieser Signatur nicht verändert.")],
  [/has been modified|was changed after/i, t("Das Dokument wurde nach der Signatur verändert.")],
  [/identity is unknown/i, t("Die Identität des Unterzeichners ist unbekannt: Sein Zertifikat steht nicht in deiner Liste vertrauenswürdiger Zertifikate.")],
  [/identity is valid/i, t("Die Identität des Unterzeichners ist gültig.")],
  [/signing time is from the clock on the signer's computer/i, t("Die Signaturzeit stammt von der Uhr des Computers, auf dem signiert wurde.")],
  [/timestamp/i, t("Die Signaturzeit ist durch einen Zeitstempel belegt.")],
];
const german = (s: string) => DETAILS.find(([re]) => re.test(s))?.[1] ?? s;

/** "D:20261002120000Z" → "02.10.2026, 12:00". */
function pdfDate(d: string | null): string {
  const m = /^D:(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?/.exec(d ?? "");
  if (!m) return d ?? "–";
  return `${m[3] ?? "01"}.${m[2] ?? "01"}.${m[1]}${m[4] ? `, ${m[4]}:${m[5] ?? "00"}` : ""}`;
}

const look = (status: string) =>
  status === "valid"
    ? { Icon: ShieldCheck, text: t("Gültig signiert"), tone: "text-[#15803d] bg-[#dcfce7]" }
    : status === "invalid"
      ? { Icon: ShieldAlert, text: t("Signatur ungültig"), tone: "text-danger bg-[#fee2e2]" }
      : { Icon: ShieldQuestion, text: t("Gültigkeit unbekannt"), tone: "text-[#b45309] bg-[#fef3c7]" };

/** A banner for signed documents, with the signatures and their checks behind it. */
export function SignatureBanner({ doc }: { doc: OpenDoc }) {
  const data = useToolData<{ signatures: Signature[]; all_valid: boolean }>(doc.id, doc.revision, "sign_list", {});
  const [open, setOpen] = useState(false);
  const signed = (data?.signatures ?? []).filter((s) => s.signed);
  if (!signed.length) return null;
  const worst = signed.some((s) => s.status === "invalid") ? "invalid" : signed.every((s) => s.status === "valid") ? "valid" : "unknown";
  const { Icon, text, tone } = look(worst);
  return (
    <>
      <div className={cn("flex shrink-0 items-center gap-2 border-b border-line px-4 py-1.5 text-sm", tone)}>
        <Icon size={16} />
        <span className="font-medium">{text}</span>
        <span className="opacity-80">
          {signed.length === 1 ? t("von {signer}", { signer: signed[0]?.signer ?? t("Unbekannt") }) : t("{n} Signaturen", { n: signed.length })}
          {worst === "unknown" && t(" – der Unterzeichner steht nicht in deiner Liste vertrauenswürdiger Zertifikate.")}
        </span>
        <div className="flex-1" />
        <Button variant="ghost" className="h-7 px-2" onClick={() => setOpen(true)}>
          {t("Details")}
        </Button>
      </div>
      {open && <SignaturesDialog doc={doc} signatures={signed} onClose={() => setOpen(false)} />}
    </>
  );
}

function SignaturesDialog({ doc, signatures, onClose }: { doc: OpenDoc; signatures: Signature[]; onClose: () => void }) {
  const { task, update, inform } = useDocs();
  const trust = async () => {
    const paths = await openDialog({ multiple: true, filters: [{ name: t("Zertifikate"), extensions: ["cer", "crt", "pem", "der", "p7b", "p7c"] }] });
    const list = Array.isArray(paths) ? paths : paths ? [paths] : [];
    if (!list.length) return;
    if (await task(() => tool("sign_trust", { paths: list }))) {
      inform(t("Zertifikat als vertrauenswürdig hinzugefügt."));
      update(doc.id, { revision: doc.revision + 1 });
    }
  };
  return (
    <Modal
      title={t("Signaturen")}
      wide
      onClose={onClose}
      footer={
        <>
          <Button className="mr-auto" onClick={() => void trust()}>
            {t("Vertrauenswürdiges Zertifikat hinzufügen …")}
          </Button>
          <Button variant="primary" onClick={onClose}>
            {t("Schließen")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {signatures.map((s) => {
          const { Icon, text, tone } = look(s.status);
          return (
            <div key={s.field} className="rounded-lg border border-line p-3 text-sm">
              <div className="flex items-center gap-2">
                <span className={cn("flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium", tone)}>
                  <Icon size={13} /> {text}
                </span>
                <span className="font-semibold">{s.signer ?? t("Unbekannt")}</span>
                <span className="text-muted">· {pdfDate(s.date)}</span>
                {s.page && (
                  <button type="button" className="ml-auto text-xs text-brand hover:underline" onClick={() => update(doc.id, { scrollTo: s.page })}>
                    {t("Seite {page}", { page: s.page })}
                  </button>
                )}
              </div>
              <ul className="mt-2 list-disc pl-5 text-muted">
                {s.details.map((d) => (
                  <li key={d}>{german(d)}</li>
                ))}
              </ul>
              <div className="mt-2 grid grid-cols-[120px_1fr] gap-x-3 gap-y-0.5 text-xs text-muted">
                {s.reason && (
                  <>
                    <span>{t("Grund")}</span>
                    <span>{s.reason}</span>
                  </>
                )}
                {s.location && (
                  <>
                    <span>{t("Ort")}</span>
                    <span>{s.location}</span>
                  </>
                )}
                {s.certificate && (
                  <>
                    <span>{t("Ausgestellt von")}</span>
                    <span className="break-all">{s.certificate.issuer}</span>
                    <span>{t("Gültig")}</span>
                    <span>
                      {t("{from} bis {to}", { from: s.certificate.valid_from.slice(0, 10), to: s.certificate.valid_to.slice(0, 10) })}
                    </span>
                  </>
                )}
                {s.algorithm && (
                  <>
                    <span>{t("Verfahren")}</span>
                    <span>{s.algorithm}</span>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}
