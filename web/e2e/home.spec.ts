import { expect, test } from "@playwright/test";
test("home refresh, sample and keyboard", async ({ page }, info) => {
  await page.goto("/");
  await page.reload();
  await expect(page).toHaveTitle(/Meritloom/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.screenshot({ path: info.outputPath("desktop.png") });
  const guide = page.getByRole("button", { name: "How it works" });
  await guide.press("Enter");
  await expect(page.getByRole("dialog")).toContainText(
    "Bring a job description",
  );
  await page.screenshot({
    path: info.outputPath("guide.png"),
    animations: "disabled",
  });
  await page.keyboard.press("Escape");
  await expect(guide).toBeFocused();
  await page.getByRole("button", { name: "Resume example" }).click();
  await page.getByText("Show original").click();
  await expect(page.getByText(/Worked on/)).toBeVisible();
  await page.keyboard.press("Escape");
  const upload = page.getByText("Upload a resume", { exact: true }).first();
  await upload.click();
  await page.keyboard.press("Escape");
  await expect(upload).toBeFocused();
});
test.describe("phone", () => {
  test.use({
    viewport: { width: 360, height: 780 },
    hasTouch: true,
    contextOptions: { reducedMotion: "reduce" },
  });
  test("touch and backdrop", async ({ page }, info) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: info.outputPath("phone.png"),
      fullPage: true,
    });
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(360);
    await page.getByText("Start from scratch").tap();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.touchscreen.tap(5, 5);
    await expect(page.getByRole("dialog")).toBeHidden();
  });
});
test("hero fits common viewport sizes without scrolling", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [
    [1366, 768],
    [1280, 640],
    [768, 1024],
    [360, 780],
    [320, 568],
    [740, 360],
  ]) {
    await page.setViewportSize({ width, height });
    expect(
      await page.evaluate(() => [
        document.documentElement.scrollWidth,
        document.documentElement.scrollHeight,
      ]),
    ).toEqual([width, height]);
  }
});
