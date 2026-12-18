import { test, expect } from "@playwright/test";
test("import requires review before saving", async ({ page }, info) => {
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
  await expect(
    page.getByRole("button", { name: /Browse files/ }),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("import.png"),
    fullPage: true,
  });
  await page.getByText("Paste text").click();
  await page.getByLabel("Resume text").fill("Python");
  await expect(page.getByRole("combobox")).toHaveCount(0);
  await page.getByRole("button", { name: "Analyze and review" }).click();
  await expect(page.getByText("Review your profile")).toBeVisible();
  await page.getByRole("button", { name: /Skills/ }).click();
  await page.getByRole("button", { name: "Edit Python", exact: true }).click();
  const skill = page.getByPlaceholder("Add a skill");
  await skill.fill("Python 3, SQL");
  await skill.press("Enter");
  await page.getByRole("button", { name: "Remove SQL" }).press("Enter");
  await expect(
    page.getByRole("button", { name: "Edit Python 3" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove SQL" })).toHaveCount(0);
  await expect(page.getByText("Save draft")).toBeVisible();
  expect(writes).toBe(0);
});
test("browse, preview and recover without sending to AI", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.route("**/api/profile", (r) =>
    r.fulfill({ body: "null", contentType: "application/json" }),
  );
  await page.route("**/api/auth/guest", (r) =>
    r.fulfill({ json: { guest: true } }),
  );
  await page.route("**/api/ingest/pdf", (r) =>
    r.fulfill({ json: { text: "Skills: Python" } }),
  );
  await page.route("**/api/extract", (r) =>
    r.request().postDataJSON().provider === "auto"
      ? r.fulfill({ status: 503, json: {} })
      : r.fulfill({ json: { contact: { name: "Sample" }, facts: [] } }),
  );
  await page.goto("/import/");
  const choose = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /Browse files/ }).click();
  await (
    await choose
  ).setFiles({
    name: "Synthetic-application-for-the-role-of-software-engineer.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF"),
  });
  await page.getByText("Preview and edit text").click();
  await expect(page.getByLabel("Resume text")).toHaveValue("Skills: Python");
  await page.getByRole("button", { name: "Analyze and review" }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "unavailable",
  );
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(375);
  await page.screenshot({
    path: info.outputPath("import-mobile.png"),
    fullPage: true,
  });
  await page.getByText("Prefer to import without AI?").click();
  await page.getByRole("button", { name: "Import without AI" }).click();
  await expect(page.getByText("Review your profile")).toBeVisible();
});
test("resume interrupted analysis without repeating completed batches", async ({
  page,
}) => {
  const calls: number[] = [];
  await page.route("**/api/profile", (r) =>
    r.fulfill({ body: "null", contentType: "application/json" }),
  );
  await page.route("**/api/auth/guest", (r) =>
    r.fulfill({ json: { id: "test", guest: true } }),
  );
  await page.route("**/api/extract", (r) => {
    const { batch } = r.request().postDataJSON();
    calls.push(batch);
    if (calls.length === 2) return r.fulfill({ status: 504, body: "Timeout" });
    const title = ["Python", "SQL"][batch];
    return r.fulfill({
      json: {
        total_batches: 2,
        contact: { name: "Sample" },
        facts: [
          {
            id: String(batch),
            section: "skill",
            title,
            source: "resume",
            evidence: title,
          },
        ],
      },
    });
  });
  await page.goto("/import/");
  await page.getByText("Paste text").click();
  await page.getByLabel("Resume text").fill("Python and SQL");
  const submit = page.getByRole("button", { name: "Analyze and review" });
  await submit.click();
  await expect(page.locator("main").getByRole("alert")).toContainText("part 2");
  await submit.click();
  await page.getByRole("button", { name: /Skills/ }).click();
  await expect(page.getByPlaceholder("Add a skill")).toHaveCount(2);
  expect(calls).toEqual([0, 1, 1]);
});
test("replace fragmented imports in the draft and retain manual roles", async ({
  page,
}) => {
  const fact = {
    section: "employment",
    title: "Designer",
    organization: "Studio",
    source: "resume",
    details: "Designed pages.\nTested flows.",
  };
  const retained = {
    ...fact,
    id: "keep",
    title: "Analyst",
    evidence: "Analyst at Studio",
  };
  await page.route("**/api/auth/guest", (r) =>
    r.fulfill({ json: { guest: true } }),
  );
  await page.route("**/api/profile", (r) =>
    r.fulfill({
      json: {
        id: "sample",
        version: 1,
        approved_version: null,
        content: {
          contact: { name: "Sample" },
          facts: [
            { ...fact, id: "old", title: "Designed pages." },
            retained,
            { ...fact, id: "manual", source: "manual", title: "Researcher" },
          ],
        },
      },
    }),
  );
  await page.route("**/api/extract", (r) =>
    r.fulfill({
      json: {
        contact: { name: "Sample" },
        facts: [
          { ...fact, id: "new" },
          { ...retained, id: "again" },
        ],
      },
    }),
  );
  await page.goto("/import/");
  await page.getByText("Paste text").click();
  await page.getByLabel("Resume text").fill("Work experience");
  await page.getByRole("button", { name: "Analyze and review" }).click();
  page.once("dialog", (d) => d.accept());
  await page.getByText("Replace previous work imports").click();
  await page.getByRole("button", { name: /Work experience/ }).click();
  const titles = page.getByLabel("Job title");
  await expect(titles).toHaveCount(3);
  await expect(titles.first()).toHaveValue("Analyst");
  await expect(titles.nth(1)).toHaveValue("Researcher");
  await expect(titles.last()).toHaveValue("Designer");
  await expect(page.getByLabel("Job description").last()).toHaveValue(
    fact.details,
  );
});
