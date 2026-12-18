import { test, expect } from "@playwright/test";
test("registration and logout", async ({ page }) => {
  await page.route("**/api/auth/*", (route) => {
    const path = route.request().url().split("/").pop();
    if (path === "me") return route.fulfill({ status: 401, json: {} });
    if (path === "logout") return route.fulfill({ status: 204 });
    return route.fulfill({
      status: 201,
      json: { email: "sample@example.com", verified: false, id: "fake" },
    });
  });
  await page.goto("/account/");
  await page.getByText("Create account").click();
  await page.getByLabel("Email address").fill("sample@example.com");
  await page.getByLabel("Password").fill("fictional example password");
  await page.getByRole("button", { name: "Register" }).click();
  await expect(page.getByText("sample@example.com")).toBeVisible();
  await page.getByText("Sign out").click();
  await expect(page.getByText("Forgot password?")).toBeVisible();
});
