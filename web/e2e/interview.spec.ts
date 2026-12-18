import { test, expect } from "@playwright/test";
test("interview resumes after a skipped topic", async ({ page }) => {
  let skipped = false;
  await page.route("**/api/interview", (r) => {
    if (r.request().method() === "POST") skipped = true;
    return r.fulfill({
      json: {
        history: [],
        entries: [],
        question: {
          topic: "goal",
          text: skipped ? "What next?" : "Your goal?",
        },
      },
    });
  });
  await page.route("**/api/auth/guest", (route) =>
    route.fulfill({ json: { guest: true } }),
  );
  await page.goto("/interview/");
  await page.getByText("Skip question").click();
  await expect(page.getByText("What next?")).toBeVisible();
  await page.reload();
  await expect(page.getByText("What next?")).toBeVisible();
});
