import { test, expect } from "@playwright/test";
test("registration and logout", async ({ page }, info) => {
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
  const password = page.getByLabel("Password", { exact: true });
  await password.fill("simple");
  await expect(page.getByText("Weak")).toBeVisible();
  await password.fill("Eight!12");
  await expect(page.getByText("Fair")).toBeVisible();
  await password.fill("Fictional!Example82");
  await expect(page.getByText("Strong")).toBeVisible();
  await page.screenshot({
    path: info.outputPath("signup.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "Register" }).click();
  await expect(page.getByText("sample@example.com")).toBeVisible();
  await page.getByText("Sign out").click();
  await expect(page.getByText("Create account")).toBeVisible();
});
