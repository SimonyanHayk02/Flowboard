#!/usr/bin/env node
/**
 * Playwright webServer command: fresh e2e database (prisma/e2e.db), migrate, seed, then `next start`.
 * Requires a prior `next build` (npm run test:e2e does it). Test-only secret, never used outside e2e.
 */
import { execSync, spawn } from "node:child_process";
import { rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const port = process.env.E2E_PORT ?? "3100";
const env = {
  ...process.env,
  DATABASE_URL: "file:./e2e.db",
  SESSION_SECRET: process.env.E2E_SESSION_SECRET ?? "e2e-only-test-secret-not-used-anywhere-else-0123456789",
  COOKIE_SECURE: "false",
  SHOW_DEMO_ACCOUNTS: "true",
};

for (const f of ["e2e.db", "e2e.db-journal"]) rmSync(join(root, "prisma", f), { force: true });
execSync("npx prisma migrate deploy", { cwd: root, env, stdio: "inherit" });
execSync("npx tsx prisma/seed.ts", { cwd: root, env, stdio: "inherit" });

const child = spawn("npx", ["next", "start", "-p", port], { cwd: root, env, stdio: "inherit" });
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
child.on("exit", (code) => process.exit(code ?? 0));
