import { test, expect } from "@playwright/test";
test("import requires review before saving", async ({ page }) => {
  let writes = 0;
  await page.route("**/api/profile", (route) => {
    if (route.request().method() !== "GET") writes++;
    return route.fulfill({ body: "null", contentType: "application/json" });
  });
  await page.route("**/api/extract", (route) =>
    route.fulfill({
      json: {
        contact: { name: "Sample" },
        facts: [
          {
            id: "a",
            section: "skill",
            title: "Python",
            source: "resume",
            evidence: "Python",
          },
        ],
      },
    }),
  );
  await page.route("**/api/auth/guest", (route) =>
    route.fulfill({ json: { guest: true } }),
  );
  await page.goto("/import/");
  await page.getByLabel("Resume text").fill("Python");
  await page.getByLabel("AI provider").selectOption("groq");
  await page.getByText("Analyze and review").click();
  await expect(page.getByText("Review your profile")).toBeVisible();
  await page.getByRole("button", { name: /Skills/ }).click();
  await page.getByLabel("Title or name").fill("Python 3");
  await expect(page.getByText("Save draft")).toBeVisible();
  expect(writes).toBe(0);
});
