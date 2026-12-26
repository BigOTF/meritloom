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
    expect(body.description).toContain("You will");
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
  await page.goto("/dashboard/chat/");
  const box = page.getByLabel("Message Meritloom");
  await box.fill("Frontend Engineer");
  await box.press("Enter");
  await expect(page.getByText(/Paste the job description below/)).toBeVisible();
  await page.screenshot({ path: info.outputPath("chat.png") });
  await box.fill("Youwill use JavaScript. JavaScript required.");
  await box.press("Enter");
  await expect(page.locator("main").getByRole("alert")).toBeVisible();
  await expect(box).toHaveValue("Youwill use JavaScript. JavaScript required.");
  await page.getByRole("button", { name: "Retry with this posting" }).click();
  await expect(page.locator(".document")).toContainText("JavaScript (JS)");
  await expect(page.getByText("1 matched", { exact: true })).toBeVisible();
  await expect(page.getByText("+100 points")).toBeVisible();
  await page.getByText("ATS alignment").click();
  await expect(page.getByText("+100 pts from 0%")).toBeVisible();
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

test("resolve evidence before download and keep skipped gaps visible", async ({
  page,
}) => {
  const fact = {
    id: "role",
    section: "employment",
    title: "Developer",
    source: "resume",
    details: "Built React pages.",
  };
  const content = { contact: { name: "Example" }, facts: [fact] };
  const example = "Built SQL reports for finance.";
  const doc = (saved: boolean) => ({
    id: "d",
    version: saved ? 2 : 1,
    name: "Developer",
    job_id: "j",
    baseline: content,
    proposal: content,
    body: {
      content: saved
        ? {
            ...content,
            facts: [{ ...fact, details: fact.details + "\n" + example }],
          }
        : content,
      template: "classic",
      rejected: [],
    },
    alignment: {
      before: 33,
      after: saved ? 67 : 33,
      total: 3,
      hits: saved ? 2 : 1,
      strong: saved ? ["React", "SQL"] : ["React"],
      missing: saved ? ["Rust"] : ["SQL", "Rust"],
      groups: { Technology: ["React", "SQL", "Rust"] },
      priorities: [],
      changes: ["Edited Developer"],
      iterations: [],
      questions: [],
    },
  });
  await page.route("**/api/profile", (r) =>
    r.fulfill({ json: { id: "p", version: 1, approved_version: 1, content } }),
  );
  await page.route("**/api/documents/generate", (r) =>
    r.fulfill({ json: doc(false) }),
  );
  await page.route("**/api/documents/d/evidence", (r) => {
    expect(r.request().postDataJSON()).toMatchObject({
      term: "SQL",
      fact_id: "role",
      version: 1,
      answer: example,
    });
    return r.fulfill({ json: doc(true) });
  });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/dashboard/chat/");
  const box = page.getByLabel("Message Meritloom");
  await box.fill("Required skills: React, SQL, Rust");
  await box.press("Enter");
  await expect(page.getByText("Same as original")).toBeVisible();
  await expect(page.locator(".coverageSegments i")).toHaveCount(3);
  await expect(page.getByText("Have you used SQL?")).toBeVisible();
  const topics = page.getByRole("group", { name: "Choose a question" });
  await topics.getByText("Rust").click();
  await expect(page.getByText("Have you used Rust?")).toBeVisible();
  await expect(page.locator(".postingQuote")).toContainText(
    "Required skills: React, SQL, Rust",
  );
  await topics.getByText("SQL").click();
  await expect(page.getByText("Download PDF")).toHaveCount(0);
  await page.route("**/api/documents/explain", (r) => {
    expect(r.request().postDataJSON()).toEqual({ term: "SQL" });
    return r.fulfill({
      json: {
        meaning: "SQL is a language for databases.",
        source: "https://example.org/guide",
      },
    });
  });
  await page.getByText("What does SQL mean?").click();
  await expect(
    page.getByText("SQL is a language for databases."),
  ).toBeVisible();
  await expect(page.getByText("Choose a resume entry")).toHaveCount(0);
  await page.getByText("Add with an example").click();
  await page.getByText("Choose a resume entry").click();
  const search = page.getByRole("combobox");
  await search.fill("unknown");
  await expect(page.getByText(/No entries found/)).toBeVisible();
  await search.press("Escape");
  await expect(search).toBeHidden();
  await page.getByText("Choose a resume entry").click();
  await page.route("**/api/documents/d/draft", (r) => {
    expect(r.request().postDataJSON()).toMatchObject({
      provider: null,
      term: "SQL",
      fact_id: "role",
    });
    return r.fulfill({
      json: {
        text: "Used SQL to [describe what you did and the result].",
        replace_index: null,
        assisted: false,
      },
    });
  });
  await search.fill("dev");
  await search.press("Enter");
  await expect(page.getByLabel("Your resume line")).toHaveValue(/Used SQL/);
  await expect(page.getByText("Confirm & rescore")).toBeDisabled();
  await page.getByLabel("Your resume line").fill(example);
  await expect(topics.getByText("Rust")).toBeDisabled();
  await page.getByText("Confirm & rescore").click();
  await expect(page.getByText("Have you used Rust?")).toBeVisible();
  await expect(page.getByRole("log")).toContainText(example);
  await expect(page.getByText(/33% → 67%/)).toBeVisible();
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(375);
  await page.getByText("No, skip this skill").click();
  await expect(page.locator(".document")).toContainText(example);
  await expect(page.getByText("2 matched", { exact: true })).toBeVisible();
  await expect(page.getByText("Download PDF")).toBeEnabled();
});
test("confirm a skill without choosing an entry", async ({ page }) => {
  const content = { contact: { name: "Example" }, facts: [] };
  const skill = {
    id: "s",
    title: "Skills",
    section: "skill",
    details: "GraphQL",
    source: "manual",
  };
  const doc = (saved: boolean) => ({
    id: "d",
    version: saved ? 2 : 1,
    name: "Developer",
    job_id: "j",
    baseline: content,
    proposal: content,
    body: {
      content: saved ? { ...content, facts: [skill] } : content,
      template: "classic",
      rejected: [],
    },
    alignment: {
      before: 0,
      after: saved ? 100 : 0,
      total: 1,
      hits: saved ? 1 : 0,
      strong: saved ? ["GraphQL"] : [],
      missing: saved ? [] : ["GraphQL"],
      groups: { Technology: ["GraphQL"] },
      priorities: [],
      changes: [],
      iterations: [],
      questions: [],
    },
  });
  await page.route("**/api/profile", (r) =>
    r.fulfill({ json: { id: "p", version: 1, approved_version: 1, content } }),
  );
  await page.route("**/api/documents/generate", (r) =>
    r.fulfill({ json: doc(false) }),
  );
  await page.route("**/api/documents/d/skills", (r) => {
    expect(r.request().postDataJSON()).toMatchObject({
      term: "GraphQL",
      version: 1,
    });
    return r.fulfill({ json: doc(true) });
  });
  await page.goto("/dashboard/chat/");
  const box = page.getByLabel("Message Meritloom");
  await box.fill("GraphQL required.");
  await box.press("Enter");
  await page.getByText("Yes, add GraphQL to Skills").click();
  await expect(page.locator(".document")).toContainText("GraphQL");
  await expect(page.getByText("Download PDF")).toBeEnabled();
});
test("rewrite summary only on approval and cap requested years", async ({
  page,
}) => {
  const fact = {
    id: "summary",
    section: "goal",
    title: "Summary",
    details: "Developer with 3+ years of experience.",
  };
  const content = { contact: { name: "Sample" }, facts: [fact] };
  const doc = {
    id: "d",
    version: 1,
    job_id: "j",
    name: "Frontend Engineer",
    baseline: content,
    proposal: content,
    body: { content, template: "classic", rejected: [] },
  };
  await page.route("**/api/profile", (r) =>
    r.fulfill({ json: { id: "p", version: 1, approved_version: 1, content } }),
  );
  await page.route("**/api/documents/generate", (r) =>
    r.fulfill({ json: doc }),
  );
  await page.route("**/api/documents/d/summary", (r) =>
    r.fulfill({
      json: {
        version: 1,
        target: "Frontend Engineer",
        requirement: "5 years",
        supported_years: 3,
        basis: "approved summary",
        role: "Developer",
        skills: ["React", "CSS"],
        highlights: ["Built checkout pages."],
      },
    }),
  );
  let saves = 0;
  await page.route("**/api/documents/d", (r) => {
    saves++;
    const body = r.request().postDataJSON().body;
    expect(body.content.facts[0].details).toContain("2+ years");
    return r.fulfill({ json: { ...doc, body, version: 2 } });
  });
  await page.setViewportSize({ width: 375, height: 850 });
  await page.goto("/dashboard/chat/");
  const box = page.getByLabel("Message Meritloom");
  await box.fill("React required.");
  await box.press("Enter");
  await page.getByText("Rewrite summary").click();
  await expect(page.getByLabel("Increase years")).toBeDisabled();
  await page.getByLabel("Decrease years").click();
  await expect(page.getByLabel("Proposed summary")).toHaveValue(/2\+ years/);
  await expect(page.locator(".document")).toContainText("3+ years");
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(375);
  expect(saves).toBe(0);
  await page.getByText("Apply summary").click();
  await expect(page.getByText("Changes saved")).toBeVisible();
  await expect(page.locator(".document")).toContainText("React and CSS");
  expect(saves).toBe(1);
});
test("workspace routes survive old bookmarks, refresh and back", async ({
  page,
}) => {
  const missing: string[] = [];
  page.on("response", (response) => {
    const path = new URL(response.url()).pathname;
    if (path.includes("/__next.") && response.status() >= 400)
      missing.push(path);
  });
  await page.route("**/api/profile", (r) =>
    r.fulfill({
      json: {
        id: "p",
        version: 1,
        approved_version: 1,
        content: { contact: { name: "Example" }, facts: [] },
      },
    }),
  );
  await page.route("**/api/documents", (r) => r.fulfill({ json: [] }));
  for (const fragment of ["", "#unknown", "#chat"]) {
    await page.goto("/dashboard/" + fragment);
    await expect(page).toHaveURL(/\/dashboard\/chat\/$/);
    await expect(page.getByLabel("Message Meritloom")).toBeVisible();
  }
  await page.getByLabel("Message Meritloom").fill("Draft");
  await page.getByRole("link", { name: "New chat" }).click();
  await expect(page.getByLabel("Message Meritloom")).toHaveValue("");
  await page.getByRole("link", { name: "Applications" }).click();
  await expect(page).toHaveURL(/\/dashboard\/applications\/$/);
  await expect(page.getByText("Tailor your first resume")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Tailor your first resume")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/dashboard\/chat\/$/);
  await expect(page.getByLabel("Message Meritloom")).toBeVisible();
  await page.goto("/dashboard/#resume");
  await expect(page).toHaveURL(/\/dashboard\/resume\/$/);
  await expect(page.getByRole("link", { name: "My resume" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(missing).toEqual([]);
});
