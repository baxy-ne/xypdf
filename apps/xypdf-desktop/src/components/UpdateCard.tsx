import { Download, RotateCw, X } from "lucide-react";
import { t } from "@/lib/i18n";
import { hideUpdateCard, installUpdate, restartApp, useUpdates } from "@/lib/updater";
import { Button, IconButton } from "./ui";

function megabytes(bytes: number) {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** The corner card for a found update, its download and the restart. */
export function UpdateCard() {
  const { visible, phase, version, notes, downloaded, total, error } = useUpdates();
  if (!visible || !["available", "downloading", "installed", "error"].includes(phase)) return null;
  const progress = total > 0 ? Math.min(100, (downloaded / total) * 100) : 0;

  return (
    <div role="status" className="fixed right-4 bottom-4 z-30 w-[360px] rounded-xl border border-line bg-surface p-4 shadow-xl">
      <div className="flex items-start justify-between gap-2">
        <div className="font-semibold">
          {phase === "installed" ? t("Update bereit") : phase === "error" ? t("Update fehlgeschlagen") : t("xypdf {version} ist da", { version: version ?? "" })}
        </div>
        {phase !== "downloading" && (
          <IconButton label={t("Ausblenden")} className="-mt-1 -mr-1" onClick={hideUpdateCard}>
            <X size={16} />
          </IconButton>
        )}
      </div>

      {phase === "available" && notes && (
        <pre className="mt-2 max-h-40 overflow-y-auto font-sans text-sm whitespace-pre-wrap text-muted">{notes}</pre>
      )}
      {phase === "error" && <p className="mt-1 text-sm text-danger">{error}</p>}
      {phase === "downloading" && (
        <div className="mt-3">
          <div className="h-1.5 overflow-hidden rounded-full bg-line">
            <div className="h-full bg-brand transition-[width]" style={{ width: `${progress}%` }} />
          </div>
          <div className="mt-1.5 text-xs text-muted tabular-nums">
            {megabytes(downloaded)}
            {total > 0 && ` ${t("von {total}", { total: megabytes(total) })}`}
          </div>
        </div>
      )}

      <div className="mt-3 flex justify-end gap-2">
        {phase === "available" && (
          <Button variant="primary" onClick={() => void installUpdate()}>
            <Download size={15} /> {t("Herunterladen und installieren")}
          </Button>
        )}
        {phase === "installed" && (
          <Button variant="primary" onClick={() => void restartApp()}>
            <RotateCw size={15} /> {t("Jetzt neu starten")}
          </Button>
        )}
      </div>
    </div>
  );
}
