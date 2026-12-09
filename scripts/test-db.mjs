#!/usr/bin/env node
/** Vitest globalSetup helper: recreates prisma/test.db from the migrations (no seed). */
import { execSync } from "node:child_process";
import { rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export function resetTestDb() {
  for (const f of ["test.db", "test.db-journal"]) rmSync(join(root, "prisma", f), { force: true });
  execSync("npx prisma migrate deploy", {
    cwd: root,
    env: { ...process.env, DATABASE_URL: "file:./test.db" },
    stdio: "ignore",
  });
}
