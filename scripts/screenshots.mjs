#!/usr/bin/env node
/**
 * README screenshots via Playwright (chromium from @playwright/test). READ-ONLY: only logs in, navigates and
 * opens a dialog — never creates, moves, comments or archives. Runs against BASE_URL (default http://localhost:3000).
 * Seeded test accounts only (@flowboard.test). Output: docs/screenshots/*.png
 */
import { chromium } from "@playwright/test";
import { mkdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "docs", "screenshots");
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const DESKTOP = { viewport: { width: 1440, height: 900 } };
const MOBILE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const MILA = ["mila@flowboard.test", "member1234"];
const ADMIN = ["admin@flowboard.test", "admin1234"];

mkdirSync(outDir, { recursive: true });

async function login(page, [email, password]) {
  await page.goto(`${BASE}/login`);
  await page.getByTestId("login-email").fill(email);
  await page.getByTestId("login-password").fill(password);
  await page.getByTestId("login-submit").click();
  await page.waitForURL(/\/board$/);
  await page.waitForLoadState("networkidle");
}

async function waitBoard(page) {
  for (const s of ["BACKLOG", "TODO", "IN_PROGRESS", "DONE"]) await page.getByTestId(`column-${s}`).waitFor();
  await page.locator('[data-testid^="task-card-"]').first().waitFor();
  await page.waitForLoadState("networkidle");
}

async function shot(page, name) {
  const file = join(outDir, name);
  await page.screenshot({ path: file });
  console.log(`saved docs/screenshots/${name} (${statSync(file).size} bytes)`);
}

const browser = await chromium.launch();
try {
  // 05 — login page, logged out, demo accounts listed
  {
    const ctx = await browser.newContext(DESKTOP);
    const page = await ctx.newPage();
    await page.goto(`${BASE}/login`);
    await page.getByTestId("login-submit").waitFor();
    await page.getByText("Test accounts").waitFor();
    await page.waitForLoadState("networkidle");
    await shot(page, "05-login.png");
    await ctx.close();
  }

  // 01 + 02 — member board and a seeded task with comments
  {
    const ctx = await browser.newContext(DESKTOP);
    const page = await ctx.newPage();
    await login(page, MILA);
    await waitBoard(page);
    await shot(page, "01-board-desktop.png");

    await page.getByTestId("task-card-seed-task-01").click(); // "Balance fuel consumption on level 3", 2 comments
    const dialog = page.getByTestId("task-dialog");
    await dialog.waitFor();
    await dialog.getByTestId("comment-item").first().waitFor();
    await page.waitForLoadState("networkidle");
    await shot(page, "02-task-dialog.png");
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });

    // 06 — "My tasks" filter (read-only: only toggles a client-side filter)
    await page.getByTestId("filter-my-tasks").click();
    await page.locator("p[role=status]").filter({ hasText: /[0-9]+ matching/ }).waitFor();
    await page.waitForLoadState("networkidle");
    await shot(page, "06-board-my-tasks.png");
    await ctx.close();
  }

  // 03 — phone-sized board
  {
    const ctx = await browser.newContext(MOBILE);
    const page = await ctx.newPage();
    await login(page, MILA);
    await waitBoard(page);
    await shot(page, "03-board-mobile.png");
    await ctx.close();
  }

  // 04 — admin users table
  {
    const ctx = await browser.newContext(DESKTOP);
    const page = await ctx.newPage();
    await login(page, ADMIN);
    await page.goto(`${BASE}/admin`);
    await page.getByTestId("admin-users-table").waitFor();
    await page.locator('[data-testid^="user-row-"]').filter({ hasText: "olga@flowboard.test" }).waitFor();
    await page.waitForLoadState("networkidle");
    await shot(page, "04-admin-users.png");
    await ctx.close();
  }
} finally {
  await browser.close();
}
