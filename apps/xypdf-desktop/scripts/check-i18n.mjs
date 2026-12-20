// Checks that every German text passed to t("…") has an English translation in src/lib/i18n.en.ts.
// Usage: node scripts/check-i18n.mjs   (exit code 1 lists the missing keys)
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const src = join(root, "src");
const dictFile = join(src, "lib", "i18n.en.ts");

/** Turns a string literal's body into its value (handles the usual escapes). */
function unescape(body) {
  return body.replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|[\s\S])/g, (_, e) => {
    if (e.length > 1 && e[0] === "u") return String.fromCodePoint(parseInt(e[1] === "{" ? e.slice(2, -1) : e.slice(1), 16));
    if (e.length > 1 && e[0] === "x") return String.fromCharCode(parseInt(e.slice(1), 16));
    return { n: "\n", t: "\t", r: "\r", 0: "\0", b: "\b", f: "\f", v: "\v", "\n": "" }[e] ?? e;
  });
}

const keys = new Set();
const dict = readFileSync(dictFile, "utf8");
for (const m of dict.matchAll(/^\s*("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')\s*:/gm)) keys.add(unescape(m[1].slice(1, -1)));

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* files(p);
    else if (/\.(ts|tsx)$/.test(name) && !/i18n(\.en)?\.ts$/.test(name)) yield p;
  }
}

const str = String.raw`("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|\`(?:[^\`\\$]|\\.|\$(?!\{))*\`)`;
// t("German") and tc("context", "German"), whose key is "context::German".
const literal = new RegExp(String.raw`(?<![\w$.])(?:t\(\s*${str}|tc\(\s*${str}\s*,\s*${str})`, "g");
const missing = [];
let used = 0;
for (const file of files(src)) {
  const text = readFileSync(file, "utf8");
  for (const m of text.matchAll(literal)) {
    used++;
    const key = m[1] !== undefined ? unescape(m[1].slice(1, -1)) : `${unescape(m[2].slice(1, -1))}::${unescape(m[3].slice(1, -1))}`;
    if (!keys.has(key)) {
      const line = text.slice(0, m.index).split("\n").length;
      missing.push(`${relative(root, file).replaceAll("\\", "/")}:${line}  ${JSON.stringify(key)}`);
    }
  }
}

if (missing.length) {
  console.error(`i18n: ${missing.length} text(s) without an English translation in src/lib/i18n.en.ts:`);
  for (const m of missing) console.error(`  ${m}`);
  process.exit(1);
}
console.log(`i18n: ${used} translated texts, ${keys.size} keys, none missing.`);
