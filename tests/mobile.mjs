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
  await page.screenshot({ path: "preview.png" });
  await page.goto(url);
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
  await page.getByRole("link").click();
  await expect(page.locator(".dial b")).toHaveText("200");
  await page.locator("nav button").last().click();
  await page.getByText("English", { exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".credit")).toContainText("Built by Katz Ventures");
} finally {
  await browser.close();
  server.httpServer.close();
}
