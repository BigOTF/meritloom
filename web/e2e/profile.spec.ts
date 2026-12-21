import { expect, test } from "@playwright/test";
test("workspace loading state is announced without a text bar", async ({
  page,
}) => {
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/profile", async (route) => {
    await wait;
    return route.fulfill({ body: "null", contentType: "application/json" });
  });
  await page.goto("/dashboard/chat/");
  await expect(page.locator(".profileLoader")).toHaveAttribute(
    "role",
    "status",
  );
  await expect(page.locator(".profileLoader i")).toHaveCount(4);
  release();
  await expect(page.locator(".profileLoader")).toHaveCount(0);
});
import type { components } from "../lib/schema";
type Profile = components["schemas"]["Profile"];
test("edit, review, approve and retain a conflicting draft", async ({
  page,
}, info) => {
  let saved: Profile | null = null;
  let conflict = false;
  await page.route("**/api/profile**", (route) => {
    const req = route.request();
    if (conflict) return route.fulfill({ status: 409, json: {} });
    if (req.url().endsWith("/approve") && saved)
      saved.approved_version = saved.version;
    else if (req.method() !== "GET")
      saved = {
        id: "example",
        version: (saved?.version ?? 0) + 1,
        approved_version: null,
        content:
          req.method() === "POST"
            ? req.postDataJSON()
            : req.postDataJSON().content,
      };
    return route.fulfill({
      contentType: "application/json",
      body: JSON.stringify(saved),
    });
  });
  await page.goto("/dashboard/#edit");
  await expect(page).toHaveURL(/\/dashboard\/edit\/$/);
  await page.getByLabel("Full name").fill("Ada Morgan");
  await page.getByText("Work experience").click();
  await expect(page.getByText(/No entries yet/)).toBeVisible();
  await page.getByText("Add entry").click();
  await page.getByLabel("Job title").fill("Designer");
  await page
    .getByRole("textbox", { name: "Start date", exact: true })
    .fill("2022");
  await page.getByRole("button", { name: "Choose start date" }).click();
  await page.getByRole("button", { name: "Mar", exact: true }).click();
  await expect(
    page.getByRole("textbox", { name: "Start date", exact: true }),
  ).toHaveValue("2022-03");
  await page.getByLabel("I currently work here").check();
  await expect(
    page.getByRole("textbox", { name: "End date", exact: true }),
  ).toBeDisabled();
  await page.getByLabel("I currently work here").uncheck();
  await expect(
    page.getByRole("textbox", { name: "End date", exact: true }),
  ).toBeEnabled();
  await page.getByLabel("I currently work here").check();
  await page.getByText("Save draft").click();
  await expect(page.getByText("Draft saved.")).toBeVisible();
  await page.getByLabel("Job title").fill("Product designer");
  await page.getByText("Save draft").click();
  await expect(page.getByText(/Draft · Version 2/)).toBeVisible();
  await page.getByText("Review profile").click();
  await page.getByText("Approve this version").click();
  await expect(page.getByText("Profile approved.")).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Approved · Version 2/)).toBeVisible();
  await page.getByText("Review profile").click();
  await expect(page.getByText(/2022-03.*Present/)).toBeVisible();
  await expect(page.getByText("Product designer")).toBeVisible();
  await expect(page.locator("fieldset")).toHaveCSS("opacity", "1");
  await page.screenshot({ path: info.outputPath("dashboard.png") });
  await page.setViewportSize({ width: 360, height: 800 });
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(360);
  await page.getByText("Contact details").first().click();
  conflict = true;
  await page.getByLabel("Full name").fill("Corrected");
  await page.getByText("Save draft").click();
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "newer draft",
  );
  await expect(page.getByLabel("Full name")).toHaveValue("Corrected");
});
test("anonymous dashboard", async ({ page }) => {
  await page.route("**/api/profile", (route) =>
    route.fulfill({ status: 401, json: {} }),
  );
  await page.goto("/dashboard/#edit");
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "Sign in",
  );
});
test("save progress stays on the action for a long mobile review", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/profile", async (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ body: "null", contentType: "application/json" });
    await wait;
    return route.fulfill({ status: 409, json: {} });
  });
  await page.goto("/dashboard/#edit");
  await page.getByText("Projects").click();
  for (let i = 0; i < 4; i++) {
    await page.getByText("Add entry").click();
    await page
      .getByLabel("Project name")
      .last()
      .fill("Demo " + i);
  }
  await page.getByText("Review profile").click();
  await expect(page.getByText("Save draft")).toBeInViewport();
  await page.getByText("Save draft").click();
  await expect(
    page.getByRole("button", { name: "Saving draft…" }),
  ).toBeDisabled();
  release();
  await expect(page.getByText("Save draft")).toBeEnabled();
});
