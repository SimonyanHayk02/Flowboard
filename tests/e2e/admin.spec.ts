import { expect, test } from "@playwright/test";
import { login } from "./helpers";

async function userRowId(page: import("@playwright/test").Page, email: string): Promise<string> {
  const row = page.locator('[data-testid^="user-row-"]').filter({ hasText: email });
  await expect(row).toHaveCount(1);
  const testId = await row.getAttribute("data-testid");
  if (!testId) throw new Error(`user row for ${email} has no data-testid`);
  return testId.replace("user-row-", "");
}

test("admin promotes a member who can then open /admin", async ({ page }) => {
  await login(page, "admin@flowboard.test", "admin1234");
  await page.goto("/admin");
  await expect(page.getByTestId("admin-users-table")).toBeVisible();

  const id = await userRowId(page, "tom@flowboard.test");
  await page.getByTestId(`user-role-select-${id}`).selectOption("ADMIN");
  await expect(page.getByTestId(`user-role-select-${id}`)).toHaveValue("ADMIN");

  await page.getByTestId("logout-button").click();
  await expect(page).toHaveURL(/\/login$/);

  await login(page, "tom@flowboard.test", "member1234");
  await page.goto("/admin");
  await expect(page.getByTestId("admin-users-table")).toBeVisible();
});

test("admin deactivates a user and that user cannot log in", async ({ page }) => {
  const email = `e2e-${Date.now()}@flowboard.test`;
  const password = "password123";

  await login(page, "admin@flowboard.test", "admin1234");
  await page.goto("/admin");
  await expect(page.getByTestId("admin-users-table")).toBeVisible();

  // Create a throwaway member so the seeded users (mila etc.) stay untouched.
  await page.getByTestId("create-user-email").fill(email);
  await page.getByTestId("create-user-name").fill("E2E Temp");
  await page.getByTestId("create-user-password").fill(password);
  await page.getByTestId("create-user-role").selectOption("MEMBER");
  await page.getByTestId("create-user-submit").click();

  const id = await userRowId(page, email);
  const toggle = page.getByTestId(`user-active-toggle-${id}`);
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");

  await page.getByTestId("logout-button").click();
  await expect(page).toHaveURL(/\/login$/);

  await page.getByTestId("login-email").fill(email);
  await page.getByTestId("login-password").fill(password);
  await page.getByTestId("login-submit").click();
  await expect(page.getByTestId("login-error")).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});
