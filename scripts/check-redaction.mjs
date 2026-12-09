#!/usr/bin/env node
/**
 * Counts matches of the git-ignored .redact.local patterns across a directory tree WITHOUT printing matched values.
 * Usage: node scripts/check-redaction.mjs [dir]   (default: project root). Exit 1 if any match is found.
 * Skips node_modules, .next, .git, binary files and .redact.local itself. Prints only pattern line numbers and counts.
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = process.argv[2] ?? root;
const rulesFile = join(root, ".redact.local");
if (!existsSync(rulesFile)) {
  console.error("check-redaction: .redact.local not found");
  process.exit(2);
}

const rules = [];
readFileSync(rulesFile, "utf8")
  .split("\n")
  .forEach((line, i) => {
    if (!line.trim() || line.trim().startsWith("#")) return;
    const raw = line.split("=>")[0].trim().replace(/^\(\?i\)/, "");
    try {
      rules.push({ line: i + 1, re: new RegExp(raw, "gi") });
    } catch {
      console.error(`.redact.local line ${i + 1}: invalid regular expression (pattern not shown)`);
      process.exit(2);
    }
  });

const SKIP_DIRS = new Set(["node_modules", ".next", ".git"]);
const BINARY = /\.(png|jpe?g|gif|ico|webp|zip|db|sqlite3?|woff2?|ttf)$/i;
let files = 0;
let total = 0;
const byRule = new Map();
const byFile = new Map();

(function walk(d) {
  for (const e of readdirSync(d, { withFileTypes: true })) {
    if (SKIP_DIRS.has(e.name)) continue;
    const p = join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.isFile() && !BINARY.test(e.name) && e.name !== ".redact.local") {
      let text;
      try {
        text = readFileSync(p, "utf8");
      } catch {
        continue;
      }
      files++;
      for (const r of rules) {
        const n = (text.match(r.re) || []).length;
        if (n) {
          total += n;
          byRule.set(r.line, (byRule.get(r.line) ?? 0) + n);
          byFile.set(relative(dir, p), (byFile.get(relative(dir, p)) ?? 0) + n);
        }
      }
    }
  }
})(dir);

console.log(`check-redaction: ${rules.length} patterns, ${files} text files scanned under ${relative(root, dir) || "."}`);
for (const [line, n] of byRule) console.log(`  pattern on .redact.local line ${line}: ${n} match(es)`);
for (const [f, n] of byFile) console.log(`  file ${f}: ${n} match(es)`);
console.log(`check-redaction: total matches = ${total}`);
process.exit(total === 0 ? 0 : 1);
