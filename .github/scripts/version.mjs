// Computes the next release from Conventional Commits.
//
//   node .github/scripts/version.mjs canary|stable
//
// Prints JSON: { skip, version, tag, prerelease, notes }.
// - The target X.Y.Z is the last stable tag bumped by the commits since it: a breaking change
//   bumps major (minor before 1.0), feat bumps minor, fix and perf bump patch. Other types
//   (docs, chore, ci, refactor, test, build, style) release nothing: skip is true.
// - canary: X.Y.Z-canary.N, N one past the highest canary of that target.
// - Without a stable tag, history counts from FORK_BASE (upstream PdfCraft's history is not ours).

import { execFileSync } from "node:child_process";

const FORK_BASE = "95ca06887";
const channel = process.argv[2];
if (channel !== "canary" && channel !== "stable") throw new Error("usage: version.mjs canary|stable");

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();

const parse = (tag) => {
  const m = /^v(\d+)\.(\d+)\.(\d+)(?:-canary\.(\d+))?$/.exec(tag);
  return m ? { major: +m[1], minor: +m[2], patch: +m[3], canary: m[4] === undefined ? null : +m[4], tag } : null;
};
const order = (a, b) => a.major - b.major || a.minor - b.minor || a.patch - b.patch || (a.canary ?? Infinity) - (b.canary ?? Infinity);

const tags = git("tag", "--list", "v*").split("\n").map(parse).filter(Boolean).sort(order);
const stable = tags.filter((t) => t.canary === null);
const lastStable = stable.at(-1) ?? null;

function commits(range) {
  const raw = git("log", range, "--no-merges", "--format=%s%x1f%b%x1e");
  return raw
    .split("\x1e")
    .map((c) => c.trim())
    .filter(Boolean)
    .map((c) => {
      const [subject = "", body = ""] = c.split("\x1f");
      const m = /^(\w+)(?:\(([^)]*)\))?(!)?:\s*(.+)$/.exec(subject);
      return {
        subject,
        type: m?.[1] ?? null,
        scope: m?.[2] ?? null,
        breaking: Boolean(m?.[3]) || /^BREAKING[ -]CHANGE:/m.test(body),
        message: m?.[4] ?? subject,
      };
    });
}

const sinceStable = commits(`${lastStable ? lastStable.tag : FORK_BASE}..HEAD`);
const base = lastStable ?? { major: 0, minor: 0, patch: 0 };
let level = null; // "major" | "minor" | "patch"
for (const c of sinceStable) {
  if (c.breaking) level = "major";
  else if (c.type === "feat" && level !== "major") level = "minor";
  else if ((c.type === "fix" || c.type === "perf") && !level) level = "patch";
}

if (!level) {
  process.stdout.write(JSON.stringify({ skip: true, reason: "no feat, fix, perf or breaking commit since the last stable release" }));
  process.exit(0);
}
if (level === "major" && base.major === 0) level = "minor";
const target =
  level === "major"
    ? { major: base.major + 1, minor: 0, patch: 0 }
    : level === "minor"
      ? { major: base.major, minor: base.minor + 1, patch: 0 }
      : { major: base.major, minor: base.minor, patch: base.patch + 1 };
const core = `${target.major}.${target.minor}.${target.patch}`;

let version = core;
let notesSince = lastStable?.tag ?? FORK_BASE;
if (channel === "canary") {
  const same = tags.filter((t) => t.canary !== null && t.major === target.major && t.minor === target.minor && t.patch === target.patch);
  const n = (same.at(-1)?.canary ?? 0) + 1;
  version = `${core}-canary.${n}`;
  if (same.at(-1)) notesSince = same.at(-1).tag;
  // Nothing new since the last canary: publish nothing.
  if (same.at(-1) && git("rev-list", "--count", `${same.at(-1).tag}..HEAD`) === "0") {
    process.stdout.write(JSON.stringify({ skip: true, reason: `HEAD is already ${same.at(-1).tag}` }));
    process.exit(0);
  }
}

const sections = [
  ["feat", "Neu"],
  ["fix", "Behoben"],
  ["perf", "Schneller"],
];
const changes = commits(`${notesSince}..HEAD`);
const lines = [];
const breaking = changes.filter((c) => c.breaking);
if (breaking.length) lines.push("### Wichtige Änderungen", ...breaking.map((c) => `- ${c.message}`), "");
for (const [type, title] of sections) {
  const entries = changes.filter((c) => c.type === type && !c.breaking);
  if (entries.length) lines.push(`### ${title}`, ...entries.map((c) => `- ${c.scope ? `**${c.scope}:** ` : ""}${c.message}`), "");
}
if (!lines.length) lines.push("Kleinere Verbesserungen.");

process.stdout.write(
  JSON.stringify({ skip: false, version, tag: `v${version}`, prerelease: channel === "canary", notes: lines.join("\n").trim() }),
);
