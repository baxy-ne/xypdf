// Writes the release version into the desktop app's manifests (in the runner only; the
// versions in the repository are not maintained).
//
//   node .github/scripts/set-version.mjs 0.2.0-canary.3

import { readFileSync, writeFileSync } from "node:fs";

const version = process.argv[2];
const m = /^(\d+)\.(\d+)\.(\d+)(?:-canary\.(\d+))?$/.exec(version ?? "");
if (!m) throw new Error(`invalid version: ${version}`);

const edit = (path, change) => {
  const json = JSON.parse(readFileSync(path, "utf8"));
  change(json);
  writeFileSync(path, `${JSON.stringify(json, null, 2)}\n`);
};

edit("apps/xypdf-desktop/package.json", (p) => {
  p.version = version;
});
edit("apps/xypdf-desktop/src-tauri/tauri.conf.json", (c) => {
  c.version = version;
  // MSI versions are numeric only: a canary is X.Y.Z.N, a stable release X.Y.Z.
  c.bundle.windows.wix.version = m[4] === undefined ? `${m[1]}.${m[2]}.${m[3]}` : `${m[1]}.${m[2]}.${m[3]}.${m[4]}`;
});
console.log(`version ${version}`);
