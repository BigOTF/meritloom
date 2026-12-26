import { test, expect } from "@playwright/test";
test("edit, compare and recover a conflicting save", async ({ page }) => {
  const skill = { id: "a", section: "skill", title: "JS", details: "" };
  const contact = { name: "Ada" };
  const facts = [
    skill,
    {
      id: "b",
      title: "Designer",
      section: "employment",
      details: "Built forms",
    },
  ];
  const baseline = { contact, facts };
  const doc = {
    name: "Engineer",
    id: "doc",
    baseline,
    proposal: {
      contact,
      facts: [{ ...skill, title: "JavaScript (JS)" }, facts[1]],
    },
    body: { content: baseline, template: "classic", rejected: [] },
    version: 1,
  };
  let conflict = false;
  await page.route("**/api/documents/doc", async (route) => {
    if (route.request().method() === "PUT") {
      if (conflict) return route.fulfill({ status: 409, json: {} });
      doc.body = route.request().postDataJSON().body;
      doc.version++;
    }
    return route.fulfill({ json: doc });
  });
  await page.goto("/editor/#doc");
  await page.route("**/export/pdf?*", (r) =>
    r.fulfill({ body: "%PDF", contentType: "application/pdf" }),
  );
  const download = page.waitForEvent("download");
  await page.getByText("Download PDF").click();
  expect((await download).suggestedFilename()).toBe("resume-v1.pdf");
  await page.route("**/export/docx?*", (r) =>
    r.fulfill({ status: 402, json: {} }),
  );
  await page.getByText("Download DOCX").click();
  await expect(page.getByText("Create account")).toBeVisible();
  const template = page.getByRole("button", { name: /Resume template/ });
  await template.click();
  await expect(page.locator(".sampleSheet")).toHaveCount(2);
  for (const style of ["classic", "modern"]) {
    const response = await page.request.get(`/sample-${style}.png`);
    expect(response.headers()["content-type"]).toContain("image/png");
  }
  await page.keyboard.press("Escape");
  await expect(template).toBeFocused();
  await template.press("ArrowDown");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: /^Skills/ }).click();
  await expect(page.locator(".document")).toHaveClass(/modern/);
  await page.getByText("Reject", { exact: true }).click();
  await page.getByText("Revisit suggestion").click();
  await page.getByText("Accept", { exact: true }).click();
  await expect(page.getByText("Suggestion accepted")).toBeVisible();
  await page.getByText("All sections").click();
  await page.getByLabel("Move skill down").press("Enter");
  await expect(page.locator(".document h3").first()).toHaveText("Experience");
  await page.getByLabel("Undo").click();
  await page.getByLabel("Redo").click();
  await expect(page.getByText(/Saved · v[2-9]/)).toBeVisible();
  await page.getByText("Compare original").click();
  await expect(
    page.locator(".document section").first().getByText("JS", { exact: true }),
  ).toBeVisible();
  await page.getByText("Show current").click();
  await page.getByRole("button", { name: /^Experience/ }).click();
  conflict = true;
  await page.getByLabel("Bullet points").first().fill("My unsaved correction");
  await expect(page.getByText("Load latest")).toBeVisible();
  await expect(page.locator(".document")).toContainText(
    "My unsaved correction",
  );
  page.once("dialog", (d) => d.accept());
  await page.getByText("Load latest").click();
  await expect(page.locator(".document")).toContainText("Built forms");
  await page.setViewportSize({ width: 360, height: 800 });
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.locator(".editFields")).toBeVisible();
  await page.getByText("Preview", { exact: true }).press("Enter");
  await expect(page.locator(".document")).toBeVisible();
  const zoom = page.getByRole("button", { name: "Zoom in" });
  await zoom.click();
  await zoom.click();
  await expect(zoom).toBeDisabled();
  await expect(page.getByLabel("Fit to width")).toContainText("150%");
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(360);
  await page.getByLabel("Fit to width").press("Enter");
  await expect(page.getByLabel("Fit to width")).toContainText("100%");
  await page.getByLabel("Edit Skills from preview").click();
  await expect(page.locator(".editFields h2")).toHaveText("Skills");
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(360);
});
test("edit one category, explicitly save and reopen its version", async ({
  page,
}) => {
  const content = {
    contact: { name: "Example" },
    facts: [
      { id: "s", section: "skill", title: "Frontend: React, CSS", details: "" },
      {
        id: "p",
        section: "project",
        title: "Portfolio",
        details: "Built a site.",
        url: "https://example.org",
      },
    ],
  };
  const doc = {
    id: "sample",
    name: "Developer",
    version: 1,
    baseline: content,
    proposal: content,
    body: { content, template: "classic", rejected: [] },
  };
  await page.route("**/api/documents/sample", (route) => {
    if (route.request().method() === "PUT") {
      doc.body = route.request().postDataJSON().body;
      doc.version++;
    }
    return route.fulfill({ json: doc });
  });
  await page.goto("/editor/#sample");
  await page.getByLabel("Edit Projects from preview").press("Enter");
  await expect(page.getByLabel("Project URL")).toBeVisible();
  await expect(page.locator('[data-part="project"]')).toHaveAttribute(
    "data-current",
    "true",
  );
  await page.getByRole("button", { name: "All sections" }).click();
  await page.getByRole("button", { name: /^Skills/ }).click();
  await expect(page.getByLabel("Category title")).toHaveValue("Frontend");
  await expect(page.getByLabel("Skills, separated")).toHaveValue("React, CSS");
  await expect(page.getByLabel("Project URL")).toHaveCount(0);
  await page.getByLabel("Skills, separated").fill("React, HTML");
  await page.getByText("Save now").click();
  await expect(page.getByText("Saved · v2")).toBeVisible();
  await page.reload();
  await expect(page.locator(".document")).toContainText(
    "Frontend: React, HTML",
  );
  await page.getByRole("button", { name: /^Projects/ }).click();
  await expect(page.getByLabel("Project URL")).toHaveValue(
    "https://example.org",
  );
});
