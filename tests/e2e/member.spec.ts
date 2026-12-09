import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("member creates, assigns, moves, comments and archives a task", async ({ page }) => {
  const title = `E2E task ${Date.now()}`;
  const commentText = `E2E comment ${Date.now()}`;

  await login(page, "mila@flowboard.test", "member1234");

  // Create via quick-add in BACKLOG
  await page.getByTestId("quick-add-BACKLOG").fill(title);
  await page.getByTestId("quick-add-BACKLOG").press("Enter");

  const card = page.locator('[data-testid^="task-card-"]').filter({ hasText: title });
  await expect(card).toHaveCount(1);
  await expect(page.getByTestId("column-BACKLOG").locator('[data-testid^="task-card-"]').filter({ hasText: title })).toHaveCount(1);

  // Open and assign to Tom Developer
  await card.click();
  const dialog = page.getByTestId("task-dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByTestId("task-assignee-select").selectOption({ label: "Tom Developer" });
  await dialog.getByTestId("task-save-button").click();
  // Save closes the dialog when the PATCH succeeds; reopen and check the assignee really is Tom.
  await expect(dialog).toBeHidden();
  await card.click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId("task-assignee-select").locator("option:checked")).toHaveText("Tom Developer");

  // Move to IN_PROGRESS via the Status select
  await dialog.getByTestId("task-status-select").selectOption("IN_PROGRESS");
  await expect(dialog.getByTestId("task-status-select")).toHaveValue("IN_PROGRESS");

  // Close and verify placement
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(
    page.getByTestId("column-IN_PROGRESS").locator('[data-testid^="task-card-"]').filter({ hasText: title }),
  ).toHaveCount(1);

  // Reopen, comment
  await page
    .getByTestId("column-IN_PROGRESS")
    .locator('[data-testid^="task-card-"]')
    .filter({ hasText: title })
    .click();
  await expect(dialog).toBeVisible();
  await dialog.getByTestId("comment-input").fill(commentText);
  await dialog.getByTestId("comment-submit").click();
  await expect(dialog.getByTestId("comment-item").filter({ hasText: commentText })).toHaveCount(1);

  // Archive
  await dialog.getByTestId("archive-button").click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-testid^="task-card-"]').filter({ hasText: title })).toHaveCount(0);

  // Archived view shows it
  await page.getByTestId("archived-toggle").click();
  await expect(page.locator('[data-testid^="archived-row-"]').filter({ hasText: title })).toHaveCount(1);
});
