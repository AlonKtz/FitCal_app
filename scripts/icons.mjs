import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";

const browser = await chromium.launch({ channel: "msedge" });
try {
  const page = await browser.newPage();
  const icon = readFileSync("public/icon.svg", "utf8");
  for (const size of [180, 192, 512]) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      '<body style="margin:0;background:#101112">' + icon + "</body>",
    );
    await page.screenshot({ path: "public/icon-" + size + ".png" });
  }
} finally {
  await browser.close();
}
