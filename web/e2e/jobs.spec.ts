import { test, expect } from "@playwright/test";
const id = "12345678-1234-1234-1234-123456789012";
const fact = {
  id: "tech",
  title: "JS",
  details: "",
  source: "manual",
  section: "skill",
  organization: "",
};
const content = {
  contact: { name: "Ada Morgan", phone: "", location: "Lagos" },
  facts: [fact],
};
const job = {
  id,
  title: "Frontend engineer",
  company: "Studio North",
  description: "JavaScript required. SQL preferred.",
  requirements: [
    { term: "JavaScript", kind: "required", excerpt: "JavaScript required." },
    { term: "SQL", kind: "preferred", excerpt: "SQL preferred." },
  ],
};
const matches = [
  { index: 0, evidence: ["tech"] },
  { index: 1, evidence: [], question: "How did you use SQL?" },
];
const context = { job, matches, content, profile_id: "p", revision: 2 };
const report = {
  version: "quality.v1",
  matches,
  notes: [],
  signals: [
    { name: "Required", hits: 1, total: 1, rule: "Matched required terms." },
    { name: "Preferred", hits: 0, total: 1, rule: "Matched preferred terms." },
    {
      name: "Experience",
      hits: 0,
      total: 0,
      rule: "Explicit experience terms.",
    },
  ],
  similarity: null,
  shared: [],
  concept_counts: [0, 0],
};
const comparison = {
  job_id: id,
  profile_id: "p",
  revision: 2,
  mode: "Local",
  baseline: content,
  proposed: { ...content, facts: [{ ...fact, title: "JavaScript (JS)" }] },
  before: report,
  after: report,
  changes: [
    { fact_id: "tech", reason: "Expanded a matching skill abbreviation" },
  ],
};
test("inspect evidence and review a follow-up without saving", async ({
  page,
}, info) => {
  let writes = 0;
  await page.route("**/api/profile", (r) => {
    if (r.request().method() !== "GET") writes++;
    return r.fulfill({
      json: { id: "p", version: 2, approved_version: 2, content },
    });
  });
  await page.route("**/api/jobs", (r) => r.fulfill({ json: job }));
  await page.route("**/match", (r) => r.fulfill({ json: context }));
  await page.route("**/tailor**", (r) => r.fulfill({ json: comparison }));
  await page.route("**/follow-up", (r) =>
    r.fulfill({
      json: {
        ...fact,
        id: "two",
        title: "Used SQL at university",
        section: "achievement",
      },
    }),
  );
  await page.goto("/jobs/");
  await page.getByLabel("Job description").fill(job.description);
  await page.getByRole("button", { name: "Save and compare" }).click();
  await expect(page.getByText("Match breakdown")).toBeVisible();
  await expect(
    page.getByText("Unavailable", { exact: true }).first(),
  ).toBeVisible();
  const metric = page.locator("summary").filter({ hasText: "Required" });
  await metric.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText(/Matched required terms/)).toBeVisible();
  await page.getByText("JavaScript", { exact: true }).click();
  await page.getByText("View source · JS").click();
  await expect(page.locator("#original-tech")).toBeFocused();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: info.outputPath("jobs.png"), fullPage: true });
  await page.setViewportSize({ width: 360, height: 800 });
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(360);
  await page.getByRole("button", { name: "Show gaps only" }).click();
  await page.getByText("SQL", { exact: true }).click();
  await page.getByText("Skip", { exact: true }).click();
  await page.getByText("Answer later").click();
  await page.getByLabel("How did you use SQL?").fill("Used SQL at university");
  await page.getByText("Review answer").click();
  await expect(page.getByText("Used SQL at university")).toBeVisible();
  expect(writes).toBe(0);
});
test("reject mismatched reports on reload", async ({ page }) => {
  await page.route("**/match", (r) => r.fulfill({ json: context }));
  await page.route("**/tailor**", (r) =>
    r.fulfill({
      json: { ...comparison, after: { ...report, version: "old" } },
    }),
  );
  await page.goto("/jobs/#" + id);
  await expect(page.getByText(/Could not reopen/)).toBeVisible();
  await expect(page.getByText("Match breakdown")).toHaveCount(0);
});
test("sign in before job creation", async ({ page }) => {
  await page.route("**/api/profile", (r) =>
    r.fulfill({ status: 401, json: {} }),
  );
  await page.goto("/jobs/");
  await page.getByLabel("Job description").fill(job.description);
  await page.getByText("Save and compare").click();
  await expect(page.getByText(/Sign in before saving/)).toBeVisible();
});
test("pending comparison shows a compact status until the request fails", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/match", async (route) => {
    await gate;
    await route.fulfill({ status: 503, json: {} });
  });
  await page.goto("/jobs/#" + id);
  const progress = page
    .getByRole("status")
    .filter({ hasText: "Opening your job match" });
  try {
    await expect(progress).toBeVisible();
    expect(
      await progress.evaluate(
        (node) => node.clientWidth < node.parentElement!.clientWidth,
      ),
    ).toBe(true);
    await expect(page.getByText("Working…")).toHaveCount(0);
  } finally {
    release();
  }
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(progress).toHaveCount(0);
});
