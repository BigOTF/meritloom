import { test, expect } from "@playwright/test";
test("admin fails closed and displays only authorized aggregates", async ({
  page,
}) => {
  await page.route("**/api/admin/metrics", (route) =>
    route.fulfill({ status: 403, json: {} }),
  );
  await page.goto("/admin/");
  await expect(page.getByRole("status")).toContainText("Dashboard unavailable");
  await expect(page.getByText("Service overview")).toHaveCount(0);
  await page.route("**/api/admin/metrics", (route) =>
    route.fulfill({
      json: {
        health: "ok",
        registrations: 3,
        active: 1,
        uploads: 5,
        generations: 2,
        exports: 0,
        providers: [],
        daily: [],
        evaluations: [],
      },
    }),
  );
  await page.reload();
  await expect(page.getByText("No model requests yet.")).toBeVisible();
});
