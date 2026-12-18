import { expect, test } from "@playwright/test";

test("static home survives refresh", async ({ page }) => {
  await page.goto("/");
  await page.reload();
  await expect(page).toHaveTitle(/Meritloom/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
