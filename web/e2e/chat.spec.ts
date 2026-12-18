import { test, expect } from "@playwright/test";

test("role, posting, retry, tailored preview and original", async ({
  page,
}, info) => {
  const fact = {
    id: "a",
    title: "JS",
    section: "skill",
    details: "",
    organization: "",
    source: "resume",
  };
  const content = { contact: { name: "Ada Example" }, facts: [fact] };
  const proposed = {
    ...content,
    facts: [{ ...fact, title: "JavaScript (JS)" }],
  };
  let key = "";
  await page.route("**/api/profile", (route) =>
    route.fulfill({
      json: { id: "p", version: 1, approved_version: 1, content },
    }),
  );
  await page.route("**/api/documents/generate", (route) => {
    const body = route.request().postDataJSON();
    expect(body.provider).toBeNull();
    expect(body.title).toBe("Frontend Engineer");
    if (!key) {
      key = body.request_id;
      return route.fulfill({ status: 503, json: {} });
    }
    expect(body.request_id).toBe(key);
    return route.fulfill({
      json: {
        id: key,
        version: 1,
        name: body.title,
        alignment: {
          before: 0,
          after: 100,
          total: 1,
          hits: 1,
          strong: ["JavaScript"],
          missing: [],
          groups: { Technology: ["JavaScript"] },
          priorities: ["Check accuracy"],
          iterations: [
            { label: "Rank approved evidence", kept: true, score: 100 },
          ],
          changes: ["Expanded JS"],
          questions: [],
        },
        job_id: "test",
        baseline: content,
        proposal: proposed,
        body: { content: proposed, template: "classic", rejected: [] },
      },
    });
  });
  await page.goto("/dashboard/");
  const box = page.getByLabel("Message Meritloom");
  await box.fill("Frontend Engineer");
  await box.press("Enter");
  await expect(page.getByText(/Paste the job description below/)).toBeVisible();
  await page.screenshot({ path: info.outputPath("chat.png") });
  await box.fill("JavaScript required.");
  await box.press("Enter");
  await expect(page.locator("main").getByRole("alert")).toBeVisible();
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.locator(".document")).toContainText("JavaScript (JS)");
  await expect(page.getByText("1 matched · 0 missing")).toBeVisible();
  await expect(page.getByText("+100 points")).toBeVisible();
  await page.getByText("ATS alignment").click();
  await expect(page.getByText("0 → 100/100")).toBeVisible();
  await expect(page.getByText("Strong matches")).toBeVisible();
  await expect(page.getByText("Download PDF")).toBeEnabled();
  await page.getByText("Compare original").click();
  await expect(page.getByText("Download PDF")).toBeDisabled();
  await expect(page.locator(".document")).not.toContainText("JavaScript");
  await page.setViewportSize({ width: 360, height: 800 });
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(360);
  await page.getByText("Start over").click();
  await expect(box).toHaveValue("");
});
