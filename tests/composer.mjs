import { preview } from "vite";
import { chromium, expect } from "@playwright/test";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4177, strictPort: true },
});
const browser = await chromium.launch({ channel: "msedge" });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(5000);
  await page.route("**/assets/cloud-*.js", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `
export const owner=async()=>true
export const client={auth:{onAuthStateChange(){},getSession:async()=>({data:{session:true}})},functions:{invoke:async()=>({data:{reply:'אומדן',items:[{name:'אורז',grams:125,kcal:160,p:20,c:0,f:0}]}})}}
export const loadDay=async date=>({date,steps:0,active:0,mode:1,goal:2000,targets:[100,150,50],meals:[]})
export const writeDay=async(day,fn)=>{const copy=structuredClone(day);fn(copy);return copy}
`,
    }),
  );
  await page.goto("http://127.0.0.1:4177/FitCal_app/?cloud");
  const field = page.locator("footer .draft");
  await expect(field).toBeInViewport();
  await page.screenshot({ path: "preview-home.png" });
  await field.fill("אורז 125 גרם");
  await field.press("Enter");
  await page.getByText("אישור ושליחה").click();
  await page.getByText(/אישור ושמירה/).click();
  await expect(field).toHaveValue("");
  await expect(page.locator(".dial b")).toHaveText("1,800");
  const chooser = page.waitForEvent("filechooser");
  await page.getByLabel("צילום או בחירת תמונה").click();
  await (await chooser).setFiles("preview-home.png");
  await page.getByLabel("שליחה לניתוח").click();
  await expect(page.getByText(/אישור ושמירה/)).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByText("הזנה ידנית").click();
  await expect(page.locator("input[name=grams]")).toBeVisible();
} finally {
  await browser.close();
  server.httpServer.close();
}
