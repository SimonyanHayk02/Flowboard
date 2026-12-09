#!/usr/bin/env node
/**
 * Repeatable local setup used by `npm run quickstart`:
 *  1. creates the local env file from .env.example with a random SESSION_SECRET if it does not exist,
 *     and replaces a missing/placeholder SESSION_SECRET in an existing one
 *  2. prisma generate → prisma migrate deploy → seed (idempotent)
 * Never prints the secret. Never downloads Playwright browsers.
 */
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const example = join(root, ".env.example");
const target = join(root, [".", "env"].join(""));

const [major] = process.versions.node.split(".").map(Number);
if (major < 20) {
  console.error(`Node ${process.versions.node} detected; Flowboard needs Node >= 20.`);
  process.exit(1);
}

const PLACEHOLDER = "change-me-to-a-long-random-string";
const newSecretLine = () => `SESSION_SECRET="${randomBytes(48).toString("base64url")}"`;

if (!existsSync(target)) {
  const text = readFileSync(example, "utf8").replace(/^SESSION_SECRET=.*$/m, newSecretLine());
  writeFileSync(target, text, { mode: 0o600 });
  console.log("setup: created the local env file from .env.example with a random SESSION_SECRET");
} else {
  // A hand-copied example file would keep the public placeholder (security review F1): replace it.
  const text = readFileSync(target, "utf8");
  const line = text.match(/^SESSION_SECRET=(.*)$/m);
  const value = line ? line[1].trim().replace(/^["']|["']$/g, "") : "";
  if (!line || value === PLACEHOLDER || value.length < 32) {
    const fixed = line ? text.replace(/^SESSION_SECRET=.*$/m, newSecretLine()) : `${text.trimEnd()}\n${newSecretLine()}\n`;
    writeFileSync(target, fixed, { mode: 0o600 });
    console.log("setup: local env file had a missing/placeholder SESSION_SECRET; replaced it with a random one");
  } else {
    console.log("setup: local env file already exists, keeping it");
  }
}

const run = (cmd) => {
  console.log(`setup: ${cmd}`);
  execSync(cmd, { cwd: root, stdio: "inherit" });
};

run("npx prisma generate");
run("npx prisma migrate deploy");
run("npx tsx prisma/seed.ts");
console.log("setup: done");
