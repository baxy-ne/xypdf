import { resolveResource } from "@tauri-apps/api/path";
import { openPath, openUrl } from "@tauri-apps/plugin-opener";
import { RefreshCw, X } from "lucide-react";
import { useEffect } from "react";
import { applyTheme, currentTheme, setAuthor, type Theme, useAuthor } from "@/lib/author";
import { langSetting, setLang, t } from "@/lib/i18n";
import { useState as useThemeState } from "react";
import { type Channel, checkForUpdate, setAutoCheck, setChannel, useUpdates } from "@/lib/updater";
import { Button, IconButton, Logo } from "./ui";

const REPO = "https://github.com/baxy-ne/xypdf";

/** Opens one of the licence files installed with the app in the default text viewer. */
async function openLicence(file: string) {
  try {
    await openPath(await resolveResource(`licenses/${file}`));
  } catch {
    // A build without the bundled files (development): show the repository's copy instead.
    await openUrl(`${REPO}/blob/main/${file === "THIRD-PARTY-LICENSES.txt" ? "ATTRIBUTION.md" : file.replace(/\.txt$/, "")}`);
  }
}

function statusText(phase: string, version: string | null, error: string) {
  switch (phase) {
    case "checking":
      return t("Suche nach Updates …");
    case "up-to-date":
      return t("xypdf ist auf dem neuesten Stand.");
    case "available":
    case "downloading":
      return t("Version {version} ist verfügbar.", { version: version ?? "" });
    case "installed":
      return t("Update installiert. Starte xypdf neu, um es zu verwenden.");
    case "error":
      return t("Die Suche ist fehlgeschlagen: {error}", { error });
    default:
      return "";
  }
}

export function Settings({ onClose }: { onClose: () => void }) {
  const { channel, autoCheck, currentVersion, phase, version, error } = useUpdates();
  const author = useAuthor((s) => s.author);
  const [theme, setTheme] = useThemeState<Theme>(currentTheme);
  const language = langSetting();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const choose = (c: Channel) => {
    setChannel(c);
    void checkForUpdate(true);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/30 p-6" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        className="flex max-h-full w-full max-w-lg flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <h2 id="settings-title" className="text-base font-semibold">
            {t("Einstellungen")}
          </h2>
          <IconButton label={t("Schließen")} onClick={onClose}>
            <X size={18} />
          </IconButton>
        </div>

        <div className="flex flex-col gap-6 overflow-y-auto px-5 py-5">
          <div className="flex items-center gap-4">
            <Logo size={48} />
            <div>
              <div className="text-lg font-semibold">xypdf</div>
              <div className="text-sm text-muted">{t("Version {version}", { version: currentVersion || "–" })}</div>
            </div>
          </div>

          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">{t("Dein Name")}</h3>
            <input
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder={t("Name für Kommentare und Ausfüllen")}
              className="h-9 rounded-md border border-line bg-surface px-3 text-sm outline-none focus:border-brand"
            />
            <p className="text-xs text-muted">{t("Erscheint als Verfasser deiner Kommentare, Markierungen und Unterschriften.")}</p>
          </section>

          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">{t("Darstellung")}</h3>
            <div className="flex gap-1 rounded-lg bg-panel p-1">
              {(
                [
                  ["system", t("Wie Windows")],
                  ["light", t("Hell")],
                  ["dark", t("Dunkel")],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setTheme(value);
                    applyTheme(value);
                  }}
                  className={`flex-1 rounded-md py-1.5 text-sm ${theme === value ? "bg-surface font-medium shadow" : "text-muted hover:text-ink"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">{t("Sprache")}</h3>
            <div className="flex gap-1 rounded-lg bg-panel p-1">
              {(
                [
                  ["system", t("Wie Windows")],
                  ["de", "Deutsch"],
                  ["en", "English"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => value !== language && setLang(value)}
                  className={`flex-1 rounded-md py-1.5 text-sm ${language === value ? "bg-surface font-medium shadow" : "text-muted hover:text-ink"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted">{t("xypdf wird neu geladen, wenn du die Sprache wechselst.")}</p>
          </section>

          <section className="flex flex-col gap-3">
            <h3 className="text-sm font-semibold">{t("Update-Kanal")}</h3>
            {(
              [
                ["stable", t("Stabil"), t("Geprüfte Versionen. Empfohlen.")],
                ["canary", "Canary", t("Neueste Entwicklungsstände, früher, aber weniger erprobt.")],
              ] as const
            ).map(([value, title, hint]) => (
              <label key={value} className="flex cursor-pointer items-start gap-3 rounded-lg border border-line p-3 has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
                <input type="radio" name="channel" className="mt-1 accent-brand" checked={channel === value} onChange={() => choose(value)} />
                <span>
                  <span className="block font-medium">{title}</span>
                  <span className="block text-sm text-muted">{hint}</span>
                </span>
              </label>
            ))}
            {channel === "stable" && currentVersion.includes("-canary") && (
              <p className="text-sm text-muted">
                {t("Du verwendest eine Canary-Version. Sie bleibt installiert, bis eine neuere stabile Version erscheint.")}
              </p>
            )}
            <label className="flex cursor-pointer items-center gap-3 text-sm">
              <input type="checkbox" className="accent-brand" checked={autoCheck} onChange={(e) => setAutoCheck(e.target.checked)} />
              {t("Beim Start automatisch nach Updates suchen")}
            </label>
            <div className="flex items-center gap-3">
              <Button onClick={() => void checkForUpdate(true)} disabled={phase === "checking" || phase === "downloading"}>
                <RefreshCw size={15} className={phase === "checking" ? "animate-spin" : undefined} /> {t("Jetzt suchen")}
              </Button>
              <span className="text-sm text-muted">{statusText(phase, version, error)}</span>
            </div>
          </section>

          <section className="flex flex-col gap-2 text-sm text-muted">
            <h3 className="text-sm font-semibold text-ink">{t("Lizenzen")}</h3>
            <p>
              {t(
                "xypdf ist freie Software unter der MIT- oder Apache-2.0-Lizenz. Es ist ein unabhängiger Fork von PdfCraft (© ArtCraft Team und PdfCraft-Mitwirkende) und enthält Open-Source-Software vieler weiterer Autoren.",
              )}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button onClick={() => void openLicence("THIRD-PARTY-LICENSES.txt")}>{t("Open-Source-Lizenzen")}</Button>
              <Button onClick={() => void openLicence("NOTICE.txt")}>{t("Hinweise (NOTICE)")}</Button>
              <Button onClick={() => void openLicence("LICENSE-MIT.txt")}>{t("Lizenz von xypdf")}</Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost" onClick={() => void openUrl(REPO)}>
                {t("Quellcode auf GitHub")}
              </Button>
              <Button variant="ghost" onClick={() => void openUrl(`${REPO}/issues`)}>
                {t("Problem melden")}
              </Button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
