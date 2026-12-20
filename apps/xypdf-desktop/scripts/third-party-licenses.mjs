// Writes src-tauri/gen-licenses/third-party-licenses.txt: every Rust crate built into the desktop app (for this
// platform) and every npm package bundled into its frontend, with their licence texts. The file
// ships in the installer and shows under "Über & Updates ▸ Open-Source-Lizenzen".
//
//   node scripts/third-party-licenses.mjs        (from apps/xypdf-desktop)

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const here = path.resolve(import.meta.dirname, "..");
const out = path.join(here, "src-tauri", "gen-licenses", "third-party-licenses.txt");
const LICENSE_FILE = /^(licen[cs]e|copying|notice|copyright|unlicense|authors)([-._].*)?$/i;
const MAX_TEXT = 64 * 1024;

const readLicences = (dir) => {
  if (!dir || !existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && LICENSE_FILE.test(e.name))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((e) => ({ name: e.name, text: readFileSync(path.join(dir, e.name), "utf8").slice(0, MAX_TEXT).trim() }));
};

// ---- Rust: the normal (not build or dev) dependency closure of xypdf-desktop on this platform.
const host = execFileSync("rustc", ["-vV"], { encoding: "utf8" }).match(/^host: (.+)$/m)?.[1]?.trim();
const metadata = JSON.parse(
  execFileSync("cargo", ["metadata", "--format-version", "1", "--locked", "--filter-platform", host], {
    cwd: path.join(here, "src-tauri"),
    encoding: "utf8",
    maxBuffer: 1 << 30,
  }),
);
const packages = new Map(metadata.packages.map((p) => [p.id, p]));
const nodes = new Map(metadata.resolve.nodes.map((n) => [n.id, n]));
const members = new Set(metadata.workspace_members);
const root = metadata.packages.find((p) => p.name === "xypdf-desktop");
if (!root) throw new Error("xypdf-desktop not found in cargo metadata");

const seen = new Set();
const stack = [root.id];
while (stack.length) {
  const id = stack.pop();
  if (seen.has(id)) continue;
  seen.add(id);
  for (const dep of nodes.get(id)?.deps ?? []) {
    if (dep.dep_kinds.some((k) => k.kind === null)) stack.push(dep.pkg);
  }
}
const crates = [...seen]
  .filter((id) => !members.has(id))
  .map((id) => packages.get(id))
  .filter(Boolean)
  .sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));

// ---- npm: the frontend's runtime dependencies and theirs.
const npm = new Map();
const visit = (name, fromDir) => {
  let dir = fromDir;
  let pkgDir = null;
  while (dir) {
    const candidate = path.join(dir, "node_modules", name);
    if (existsSync(path.join(candidate, "package.json"))) {
      pkgDir = candidate;
      break;
    }
    const parent = path.dirname(dir);
    dir = parent === dir ? null : parent;
  }
  if (!pkgDir) return;
  const pkg = JSON.parse(readFileSync(path.join(pkgDir, "package.json"), "utf8"));
  const key = `${pkg.name}@${pkg.version}`;
  if (npm.has(key)) return;
  npm.set(key, { pkg, dir: pkgDir });
  for (const dep of Object.keys(pkg.dependencies ?? {})) visit(dep, pkgDir);
};
const app = JSON.parse(readFileSync(path.join(here, "package.json"), "utf8"));
for (const dep of Object.keys(app.dependencies ?? {})) visit(dep, here);
// Tailwind writes its base styles into the bundled CSS.
visit("tailwindcss", here);

// ---- Write.
const rule = "=".repeat(78);
const lines = [
  "xypdf: third-party software",
  "",
  "xypdf includes the software listed below. Each is used under its own licence; the licence texts",
  "follow each entry. xypdf itself: see LICENSE-MIT, LICENSE-APACHE and NOTICE (it is a fork of",
  "PdfCraft by the ArtCraft Team and the PdfCraft contributors). Assets such as fonts and icons are",
  "listed in ATTRIBUTION.md.",
  "",
  `Rust crates (${crates.length}) and npm packages (${npm.size}).`,
  "",
];
for (const c of crates) {
  lines.push(rule, `${c.name} ${c.version} (Rust crate)`, `License: ${c.license ?? (c.license_file ? "see file" : "unspecified")}`);
  if (c.repository) lines.push(`Source: ${c.repository}`);
  if (c.authors?.length) lines.push(`Authors: ${c.authors.join(", ")}`);
  for (const f of readLicences(path.dirname(c.manifest_path))) lines.push("", `--- ${f.name} ---`, f.text);
  lines.push("");
}
for (const { pkg, dir } of [...npm.values()].sort((a, b) => a.pkg.name.localeCompare(b.pkg.name))) {
  const licence = typeof pkg.license === "string" ? pkg.license : (pkg.license?.type ?? "unspecified");
  const repo = typeof pkg.repository === "string" ? pkg.repository : pkg.repository?.url;
  lines.push(rule, `${pkg.name} ${pkg.version} (npm package)`, `License: ${licence}`);
  if (repo) lines.push(`Source: ${repo}`);
  for (const f of readLicences(dir)) lines.push("", `--- ${f.name} ---`, f.text);
  lines.push("");
}
// Crates that name a licence without shipping its text: the standard texts, once.
lines.push(rule, "Standard licence texts for entries above that name a licence without including it", "");
lines.push("--- Apache License 2.0 ---", readFileSync(path.join(here, "..", "..", "LICENSE-APACHE"), "utf8").trim(), "");
lines.push(
  "--- MIT License ---",
  `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`,
  "",
);
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, `${lines.join("\n")}\n`);

// Licences without a licence file get the standard text from the repository's own copies.
const missing = crates.filter((c) => readLicences(path.dirname(c.manifest_path)).length === 0).length;
console.log(`third-party-licenses.txt: ${crates.length} crates, ${npm.size} npm packages (${missing} crates name their licence without a file)`);
