import { preview } from "vite";
import { chromium, expect } from "@playwright/test";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4179, strictPort: true },
});
const browser = await chromium.launch({ channel: "msedge" });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(4000);
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== "http://127.0.0.1:4179") return route.abort();
    if (!url.pathname.includes("/assets/cloud-")) return route.continue();
    return route.fulfill({
      contentType: "application/javascript",
      body: `
 export const owner=async()=>true;
 export const loadDay=async date=>({date,steps:0,active:0,mode:1,goal:2000,targets:[100,150,50],meals:[]});
 export const client={auth:{onAuthStateChange(){},getSession:async()=>({data:{session:sessionStorage.out?null:{user:{id:"test",email:"test@example.invalid"}}}}),signOut:async()=>{sessionStorage.out="1"}},rpc:async(name,args)=>{
 if(name!=="delete_fitcal_account"||args.expected_user!=="test"||args.confirmation!=="DELETE")throw Error();
 sessionStorage.calls=String(Number(sessionStorage.calls||0)+1);
 return sessionStorage.calls==="1"?{error:{message:"recent_login_required"}}:{data:true};
 }};
 `,
    });
  });
  async function open() {
    await page.goto("http://127.0.0.1:4179/FitCal_app/?cloud");
    await page.locator(".hamburger").click();
    await page.locator("nav button").last().click();
    await page.locator(".danger summary").click();
  }
  await open();
  const submit = page.locator(".danger button"),
    input = page.locator(".danger input");
  await expect(submit).toBeDisabled();
  await input.fill("delete");
  await expect(submit).toBeDisabled();
  await input.fill("DELETE");
  page.once("dialog", (d) => d.dismiss());
  await submit.click();
  expect(await page.evaluate(() => sessionStorage.calls)).toBeUndefined();
  page.once("dialog", (d) => d.accept());
  await submit.click();
  await expect(page.locator(".danger [role=alert]")).toContainText("10");
  await open();
  await input.fill("DELETE");
  page.once("dialog", (d) => d.accept());
  await submit.click();
  await expect(
    page.getByText("חשבון FitCal נמחק", { exact: true }),
  ).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.calls)).toBe("2");
  console.log("PASS: confirmation, cancel, reauthentication and local signout");
} finally {
  await browser.close();
  server.httpServer.close();
}
