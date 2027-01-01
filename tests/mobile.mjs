import { preview } from "vite";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4176, strictPort: true },
});
import { chromium, expect } from "@playwright/test";
const browser = await chromium.launch({ channel: "msedge" });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(3500);
  const url = "http://127.0.0.1:4176/FitCal_app/";
  await page.goto(url + "?demo");
  await page.waitForSelector(".dial");
  await expect(page.locator(".credit")).toContainText("כץ יזמות");
  await expect(page.locator(".credit")).toBeInViewport();
  await page.evaluate(() => document.fonts.ready);
  const filled = page.locator(".filled").first();
  await expect(filled).toBeVisible();
  await expect
    .poll(() =>
      filled.evaluate(
        (el) =>
          el.getBoundingClientRect().width /
          el.parentElement.getBoundingClientRect().width,
      ),
    )
    .toBeGreaterThan(0.76);
  const before = await filled.evaluate(
    (el) => getComputedStyle(el, "::after").transform,
  );
  await expect
    .poll(
      () => filled.evaluate((el) => getComputedStyle(el, "::after").transform),
      { timeout: 3800 },
    )
    .not.toEqual(before);
  await expect(page.locator(".weight-card")).toContainText("78.5 kg");
  await expect(page.locator(".weight-card")).toContainText("78.34 kg");
  await expect(page.locator(".weight-card")).toContainText("+0.32 kg");
  await page.screenshot({ path: "preview.png" });
  await page.locator(".weight-card").click();
  await expect(page.locator(".weight-chart")).toBeInViewport();
  await page.keyboard.press("Escape");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(filled).toHaveCSS("animation-name", "none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(url);
  await expect(page.locator(".weight-card")).toContainText(
    "הוספת שקילה ראשונה",
  );
  await page.click(".entry");
  for (const [key, value] of Object.entries({
    name: "rice",
    grams: 125,
    kcal: 160,
    p: 20,
  }))
    await page.fill("input[name=" + key + "]", String(value));
  await page.click(".primary");
  await expect(page.locator(".dial b")).toHaveText("200");
  await page.reload();
  await expect(page.locator(".dial b")).toHaveText("200");
  await page.goto(url + "?cloud");
  await expect(page.locator(".credit")).toContainText("© 2026");
  await expect(
    page.getByRole("button", { name: "כניסה עם Google" }),
  ).toBeVisible();
  await expect(page.locator(".dial")).toHaveCount(0);
  await expect(page.locator("a[href*=local]")).toHaveCount(0);
  await page.goto(url);
  await expect(page.locator(".dial b")).toHaveText("200");
  for (const width of [360, 820, 1366]) {
    await page.setViewportSize({ width, height: 880 });
    await expect(page.locator(".dial")).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page.screenshot({ path: "preview-" + width + ".png" });
  }
  await page.locator(".hamburger").click();
  await page.getByText("הוספה למסך הבית", { exact: true }).click();
  await page.getByText("Android", { exact: true }).click();
  await expect(page.locator("ol")).toContainText("Chrome");
  await page.keyboard.press("Escape");
  await page.locator(".hamburger").click();
  await page.locator("nav button").last().click();
  await page.getByText("English", { exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".credit")).toContainText("Built by Katz Ventures");
} finally {
  await browser.close();
  server.httpServer.close();
}
