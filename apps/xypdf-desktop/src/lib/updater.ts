import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { relaunch } from "@tauri-apps/plugin-process";
import { type DownloadEvent, Update } from "@tauri-apps/plugin-updater";
import { create } from "zustand";
import { errorText } from "./engine";
import { t } from "./i18n";

export type Channel = "stable" | "canary";

type Phase = "idle" | "checking" | "available" | "downloading" | "installed" | "up-to-date" | "error";

type UpdateState = {
  channel: Channel;
  autoCheck: boolean;
  currentVersion: string;
  phase: Phase;
  /** Show the update card (an update found, or the result of a check the user started). */
  visible: boolean;
  version: string | null;
  notes: string;
  error: string;
  downloaded: number;
  total: number;
  update: Update | null;
};

const CHANNEL_KEY = "xypdf.updateChannel";
const AUTO_KEY = "xypdf.autoUpdateCheck";
const RELEASES_API = "https://api.github.com/repos/baxy-ne/xypdf/releases?per_page=30";
const DOWNLOADS = "https://github.com/baxy-ne/xypdf/releases/download/";

export const useUpdates = create<UpdateState>()(() => ({
  channel: localStorage.getItem(CHANNEL_KEY) === "canary" ? "canary" : "stable",
  autoCheck: localStorage.getItem(AUTO_KEY) !== "false",
  currentVersion: "",
  phase: "idle",
  visible: false,
  version: null,
  notes: "",
  error: "",
  downloaded: 0,
  total: 0,
  update: null,
}));

const set = useUpdates.setState;

export function setChannel(channel: Channel) {
  localStorage.setItem(CHANNEL_KEY, channel);
  set({ channel });
}

export function setAutoCheck(autoCheck: boolean) {
  localStorage.setItem(AUTO_KEY, String(autoCheck));
  set({ autoCheck });
}

type GitHubRelease = { tag_name: string; draft: boolean; assets: { name: string }[] };

/** Numeric parts of `v1.2.3` or `v1.2.3-canary.4` for ordering; null for any other tag. */
function versionKey(tag: string): number[] | null {
  const m = /^v(\d+)\.(\d+)\.(\d+)(?:-canary\.(\d+))?$/.exec(tag);
  if (!m) return null;
  // A stable release sorts after every canary of the same version.
  return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? Number.MAX_SAFE_INTEGER : Number(m[4])];
}

function compare(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** The manifest of the newest release, canaries included (a newer stable release wins). */
async function newestManifest(): Promise<string | null> {
  const response = await fetch(RELEASES_API, { headers: { Accept: "application/vnd.github+json" } });
  if (!response.ok) throw new Error(t("GitHub antwortet mit {status}", { status: response.status }));
  const releases = (await response.json()) as GitHubRelease[];
  let best: { key: number[]; tag: string } | null = null;
  for (const r of releases) {
    const key = versionKey(r.tag_name);
    if (r.draft || !key || !r.assets.some((a) => a.name === "latest.json")) continue;
    if (!best || compare(key, best.key) > 0) best = { key, tag: r.tag_name };
  }
  return best ? `${DOWNLOADS}${best.tag}/latest.json` : null;
}

let running: Promise<void> | null = null;

/** Looks for an update on the chosen channel. `manual`: the user asked, so say what came out. */
export function checkForUpdate(manual = false): Promise<void> {
  running ??= run(manual).finally(() => {
    running = null;
  });
  return running;
}

async function run(manual: boolean) {
  set({ currentVersion: await getVersion().catch(() => ""), phase: "checking", error: "", visible: manual });
  try {
    const endpoint = useUpdates.getState().channel === "canary" ? await newestManifest() : null;
    if (useUpdates.getState().channel === "canary" && !endpoint) {
      set({ phase: "up-to-date", visible: manual });
      return;
    }
    const metadata = await invoke<ConstructorParameters<typeof Update>[0] | null>("check_update", { endpoint });
    if (!metadata) {
      set({ phase: "up-to-date", visible: manual });
      return;
    }
    await useUpdates.getState().update?.close().catch(() => {});
    const update = new Update(metadata);
    set({ phase: "available", visible: true, update, version: update.version, notes: update.body?.trim() ?? "" });
  } catch (e) {
    set({ phase: "error", error: errorText(e), visible: manual });
  }
}

export async function installUpdate() {
  const { update } = useUpdates.getState();
  if (!update) return;
  let downloaded = 0;
  let total = 0;
  set({ phase: "downloading", downloaded, total, visible: true });
  try {
    await update.downloadAndInstall((event: DownloadEvent) => {
      if (event.event === "Started") total = event.data.contentLength ?? 0;
      if (event.event === "Progress") downloaded += event.data.chunkLength;
      set({ downloaded, total });
    });
    set({ phase: "installed", update: null });
  } catch (e) {
    set({ phase: "error", error: errorText(e), update: null });
  }
}

export async function restartApp() {
  try {
    await relaunch();
  } catch (e) {
    set({ phase: "error", error: errorText(e), visible: true });
  }
}

export function hideUpdateCard() {
  const { phase } = useUpdates.getState();
  if (phase !== "downloading") set({ visible: false });
}
