import { test, expect } from "@playwright/test";
test("import requires review before saving", async ({ page }, info) => {
  let writes = 0;
  await page.route("**/api/profile", (route) => {
    if (route.request().method() !== "GET") writes++;
    return route.fulfill({ body: "null", contentType: "application/json" });
  });
  const pending = Promise.withResolvers<void>();
  await page.route("**/api/extract", async (route) => {
    await pending.promise;
    return route.fulfill({
      json: {
        contact: { name: "Sample" },
        facts: [
          {
            id: "a",
            section: "skill",
            title: "Languages: Python",
            source: "resume",
            evidence: "Python",
          },
          {
            id: "tools",
            section: "skill",
            title: "AI: Tools (Alpha, Beta), RAG",
            source: "resume",
          },
        ],
      },
    });
  });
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
  await page.getByRole("button", { name: "Preview resume" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Preparing your preview" }),
  ).toBeVisible();
  pending.resolve();
  await expect(page.getByText("Resume preview")).toBeVisible();
  await expect(page.getByPlaceholder("Add a skill")).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: "Remove Tools (Alpha, Beta)" }),
  ).toBeVisible();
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
  await expect(page.getByText("Preview resume")).toBeVisible();
  expect(writes).toBe(0);
});

test("file upload opens local preview and replaces broken imports on explicit save", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const job = {
    section: "employment",
    title: "Engineer",
    organization: "Sample",
    source: "resume",
    details: "Built tools.\nTested flows.",
    stack: "React, SQL",
    id: "new",
  };
  const contact = { name: "Sample" };
  const previous = {
    id: "profile",
    version: 2,
    approved_version: 2,
    content: {
      contact,
      facts: [
        { ...job, id: "old", title: "Bad fragment" },
        { ...job, id: "manual", source: "manual", title: "Analyst" },
      ],
    },
  };
  let writes = 0;
  await page.route("**/api/auth/guest", (r) =>
    r.fulfill({ json: { guest: true } }),
  );
  await page.route("**/api/profile", (r) => {
    if (r.request().method() === "GET") return r.fulfill({ json: previous });
    writes++;
    const { content } = r.request().postDataJSON();
    expect(content.facts[0].stack).toBe("React, Go, Rust");
    expect(content.facts.map((f: typeof job) => f.title)).toEqual([
      "Engineer",
      "Analyst",
    ]);
    return r.fulfill({ json: { ...previous, version: 3, content } });
  });
  await page.route("**/api/profile/approve", (r) => {
    expect(r.request().postDataJSON().version).toBe(3);
    return r.fulfill({
      json: { ...previous, version: 3, approved_version: 3 },
    });
  });
  await page.route("**/api/ingest/pdf", (r) =>
    r.fulfill({ json: { text: "Synthetic resume" } }),
  );
  await page.route("**/api/extract", (r) => {
    expect(r.request().postDataJSON().provider).toBeNull();
    return r.fulfill({ json: { contact, facts: [job] } });
  });
  await page.goto("/import/");
  await page.locator("input[type=file]").setInputFiles({
    name: "Synthetic.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF"),
  });
  await expect(page.getByText("Resume preview")).toBeVisible();
  await expect(page.getByText("Bad fragment")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Remove React" }).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Remove SQL" }).first().click();
  await expect(page.getByRole("button", { name: "Remove SQL" })).toHaveCount(1);
  await expect(
    page.locator(".profileBullets").first().locator("li"),
  ).toHaveCount(2);
  await page.getByRole("button", { name: "Add technology" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").fill("Go, Rust");
  await dialog.getByRole("textbox").press("Enter");
  await expect(dialog).toBeHidden();
  expect(writes).toBe(0);
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(375);
  await page.getByText("Save resume & continue").click();
  await page.waitForURL("**/dashboard/chat/");
  expect(writes).toBe(1);
});
