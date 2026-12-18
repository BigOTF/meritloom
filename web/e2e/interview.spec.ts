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
test("reconnect, write a multiline answer and review on mobile", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 375, height: 812 });
  let attempts = 0;
  await page.route("**/api/auth/guest", (r) =>
    ++attempts === 1
      ? r.fulfill({ status: 503, json: {} })
      : r.fulfill({ json: { guest: true } }),
  );
  const text = "What kind of role would you like to pursue?";
  await page.route("**/api/interview", (r) => {
    const sent = r.request().method() === "POST";
    const answer = sent ? r.request().postDataJSON().answer : "";
    return r.fulfill({
      json: {
        history: sent ? [{ id: "one", question: text, answer }] : [],
        entries: sent ? [{ id: "a", section: "goal", title: answer }] : [],
        question: {
          topic: sent ? "education" : "goal",
          text: sent ? "What did you study?" : text,
        },
      },
    });
  });
  await page.route("**/api/profile", (r) =>
    r.fulfill({ body: "null", contentType: "application/json" }),
  );
  await page.goto("/interview/");
  await page.getByRole("button", { name: "Retry" }).click();
  const box = page.getByLabel("Your answer");
  await box.fill("Product designer");
  await box.press("Shift+Enter");
  await box.pressSequentially("in fintech");
  await box.press("Enter");
  await expect(page.getByRole("log")).toContainText(
    "Product designer in fintech",
  );
  await expect(page.getByText("What did you study?")).toBeVisible();
  await expect(box).toHaveValue("");
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(375);
  await page.screenshot({ path: info.outputPath("chat-mobile.png") });
  await page.setViewportSize({ width: 1366, height: 850 });
  await page.screenshot({ path: info.outputPath("chat.png") });
  await page.getByRole("button", { name: "Review answers" }).click();
  await expect(page.getByText("Review your profile")).toBeVisible();
});
