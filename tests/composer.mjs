import { preview } from "vite";
import { chromium, expect } from "@playwright/test";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4177, strictPort: true },
});
const browser = await chromium.launch({ channel: "msedge" });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/assets/cloud-*.js", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `
export const owner=async()=>true
export const client={
 from:()=>({select:()=>({maybeSingle:async()=>({data:{user_id:"test"}})})}),
 rpc:()=>({throwOnError:async()=>({data:[{category:"save",hits:3}]})}),
 auth:{onAuthStateChange(){},getSession:async()=>({data:{session:true}})},functions:{invoke:async(_,req)=>req.body.text==="delay"? new Promise((_,reject)=>{
 sessionStorage.started="yes"
 req.signal.addEventListener("abort",()=>{sessionStorage.aborted="yes";reject(Error("abort"))})
 }):(sessionStorage.lastPrompt=req.body.text,{data:{reply:'אומדן',items:[{name:'אורז',grams:125,kcal:160,p:20,c:0,f:0}]}})}}
export const readProfile=async()=>({profile:JSON.parse(sessionStorage.p||"null"),weight:{kg:80,day:"2026-01-01"}})
export const profileOnly=async()=>JSON.parse(sessionStorage.p||"null")
export const saveProfile=async p=>{sessionStorage.p=JSON.stringify(p)}
export const history=async date=>Array.from({length:27},(_,i)=>({date:new Date(Date.parse(date)-(i+1)*86400000).toISOString().slice(0,10),mode:1,goal:2000,weight:82.35-.3*Math.floor((i+1)/7),meals:[{id:"test",name:"test",kcal:2000,grams:100,p:1,c:1,f:1}]}))
export const previousWeights=async date=>(await history(date)).slice(0,13)
export const loadDay=async date=>{
 if(sessionStorage.slow)await new Promise(r=>setTimeout(r,2000));
 sessionStorage.loaded=(sessionStorage.loaded||"")+date+",";
 return {date,steps:0,active:0,mode:1,goal:2000,targets:[100,150,50],meals:[]}
}
export const writeDay=async(day,fn)=>{const copy=structuredClone(day);fn(copy);for(const c of copy.foodChoices||[])localStorage.setItem('mock:'+c.lookup,c.product);delete copy.foodChoices;if(copy.foodChoice){localStorage.setItem('mock:'+copy.foodChoice.lookup,copy.foodChoice.product);delete copy.foodChoice}return copy}
export const preferences=async keys=>new Map(keys.map(k=>[k,localStorage.getItem('mock:'+k)]))
export const preferredFood=async key=>localStorage.getItem('mock:'+key)
`,
    }),
  );
  await page.goto("http://127.0.0.1:4177/FitCal_app/?cloud");
  await page.waitForFunction(
    () => sessionStorage.loaded?.split(",").length >= 3,
  );
  const previous = page.getByLabel("יום קודם"),
    next = page.getByLabel("יום הבא");
  await previous.click();
  await page.waitForFunction(
    () => sessionStorage.loaded?.split(",").length >= 4,
  );
  await page.evaluate(() => (sessionStorage.slow = "yes"));
  await next.click();
  await expect(page.getByText("היום", { exact: true })).toBeVisible({
    timeout: 450,
  });
  await previous.click();
  await expect(page.locator(".dial")).toBeVisible({ timeout: 450 });
  await next.click();
  await page.evaluate(() => sessionStorage.removeItem("slow"));
  const field = page.locator("footer .draft");
  const start = () => page.locator(".add-meal").click();
  await start();
  await expect(field).toBeInViewport();
  await page.screenshot({ path: "preview-home.png" });
  await field.fill("125 גרם קוטג תנובה 5%");
  await field.press("Enter");
  await expect(page.getByText(/אישור ושמירה/)).toContainText("119 kcal");
  await page.getByText("החלפת מוצר").click();
  await expect(page.locator(".matches button")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await field.fill("קוטג תנובה 9% 120g");
  await field.press("Enter");
  await expect(page.getByRole("spinbutton")).toHaveValue("120");
  await expect(page.getByText(/מאגר משרד הבריאות/)).toBeVisible();
  await page.keyboard.press("Escape");
  await field.fill("מוצרבדיקה 125 גרם");
  await field.press("Enter");
  await page.getByText("אישור ושליחה").click();
  await page.getByText(/אישור ושמירה/).click();
  await start();
  await expect(page.locator(".dial b")).toHaveText("1,800");
  await field.fill("delay");
  await field.press("Enter");
  await page.waitForFunction(() => sessionStorage.started === "yes");
  await page.keyboard.press("Escape");
  await expect(field).toBeEnabled({ timeout: 750 });
  expect(await page.evaluate(() => sessionStorage.aborted)).toBe("yes");
  await field.fill("");
  const chooser = page.waitForEvent("filechooser");
  await page.getByLabel("צילום או בחירת תמונה").click();
  await (await chooser).setFiles("preview-home.png");
  await page.getByLabel("שליחה לניתוח").click();
  await expect(page.getByText(/אישור ושמירה/)).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByLabel("הסרת תמונה").click();
  await page.getByText("הזנה ידנית").click();
  await expect(page.locator("input[name=grams]")).toBeVisible();
  await page.fill("input[name=name]", "קוטג תנובה 5%");
  await page.locator(".matches button").first().click();
  await expect(page.locator("input[name=kcal]")).toHaveValue("95");
  await page.fill("input[name=grams]", "200");
  await page.getByText("שמירה", { exact: true }).click();
  await expect(page.locator(".dial b")).toHaveText("1,610");
  await page.locator(".activity").click();
  await page.getByText("אומדן לפי סוג הפעילות").click();
  await page.getByLabel("משקל בק״ג").fill("80");
  await page.getByLabel("משך בדקות").fill("30");
  await page.getByText(/החלפת הסכום היומי/).click();
  await expect(page.locator("input[name=active]")).toHaveValue("112");
  await page.keyboard.press("Escape");
  await page.locator(".pill").click();
  await page.selectOption("select[name=mode]", "0");
  await page.getByText("איך לחשב את היעד שלי?").click();
  await page.getByLabel("מין לחישוב").selectOption("0");
  await page.getByLabel("גיל", { exact: true }).fill("30");
  await page.getByLabel("גובה בס״מ").fill("180");
  await expect(page.getByLabel("משקל בק״ג")).toHaveValue("80");
  await page.getByLabel("רמת פעילות בשגרה").selectOption("0");
  await expect(page.locator(".estimate")).toContainText("2726");
  await page.getByText("שמירת פרופיל בענן").click();
  await page.getByText("הפרופיל שמור בענן").waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".pill").click();
  await page.selectOption("select[name=mode]", "0");
  await expect(page.locator(".profile-offer")).toContainText("2453");
  await page.getByText("החלת קלוריות ומאקרו").click();
  await expect(page.locator("input[name=p]")).toHaveValue("184");
  await page.keyboard.press("Escape");
  await page.locator(".pill").click();
  await page.selectOption("select[name=mode]", "0");
  await page.getByText("איך לחשב את היעד שלי?").click();
  await page.getByText("המספר ידוע לי").click();
  await page.getByLabel("קלוריות תחזוקה יומיות ידועות").fill("2400");
  await page.getByLabel("גירעון באחוזים").fill("10");
  await page.getByText(/שימוש ביעד/).click();
  await expect(page.locator("input[name=goal]")).toHaveValue("2160");
  await expect(page.getByLabel("חלוקת קלוריות", { exact: true })).toHaveValue(
    "-1",
  );
  await page.getByLabel("חלוקת קלוריות", { exact: true }).selectOption("0");
  await page.fill("input[name=goal]", "1800");
  await expect(page.locator("input[name=p]")).toHaveValue("112.5");
  await expect(page.locator("input[name=c]")).toHaveValue("202.5");
  await expect(page.locator("input[name=f]")).toHaveValue("60");
  await page.fill("input[name=p]", "120");
  await page.fill("input[name=goal]", "2000");
  await expect(page.locator("input[name=p]")).toHaveValue("120");
  await page.keyboard.press("Escape");
  await field.fill("יוגורט PRO 200 גרם");
  await field.press("Enter");
  await expect(page.locator(".matches button")).toHaveCount(2);
  await page.locator(".matches button").filter({ hasText: "עם פרי" }).click();
  await page.getByText(/אישור ושמירה/).click();
  await start();
  await page.reload();
  await start();
  await field.fill("קוטג׳ 5% תנובה 100 גרם");
  await field.press("Enter");
  await expect(page.getByText("הבחירה הקבועה שלך")).toBeVisible();
  await page.keyboard.press("Escape");
  await field.fill("יוגורט פרו 150 גרם");
  await field.press("Enter");
  await expect(page.getByText(/אישור ושמירה/)).toContainText("135 kcal");
  await page.keyboard.press("Escape");
  async function cottage(query, kcal) {
    await field.fill(query);
    await field.press("Enter");
    await expect(page.getByText(/אישור ושמירה/)).toContainText(kcal + " kcal");
  }
  await cottage("קוטג 100 גרם", 95);
  await page.getByText("החלפת מוצר").click();
  await page.locator(".matches button").filter({ hasText: "9%" }).click();
  await page.getByText(/אישור ושמירה/).click();
  await start();
  await cottage("קוטג׳ 5% 100 גרם", 95);
  await page.keyboard.press("Escape");
  await cottage("200 גרם קוטג", 252);
  await page.getByText("החלפת מוצר").click();
  await page.locator(".matches button").first().click();
  await page.keyboard.press("Escape");
  await cottage("100 גרם קוטג", 126);
  await page.keyboard.press("Escape");
  const meal = "200 גרם חזה עוף 150 גרם אורז וקוטג׳ 100 גרם";
  await field.fill(meal);
  await field.press("Enter");
  await expect(page.locator(".chat strong")).toContainText("אורז");
  await page.locator(".matches button").first().click();
  const weights = page.getByRole("spinbutton");
  await expect(weights).toHaveCount(3);
  for (const [i, n] of ["200", "150", "100"].entries())
    await expect(weights.nth(i)).toHaveValue(n);
  await expect(page.locator(".chat form")).toContainText("9%");
  await weights.first().fill("215");
  await page.getByText("החלפת מוצר").last().click();
  await page
    .locator(".matches button")
    .filter({ hasText: "תנובה" })
    .first()
    .click();
  await expect(weights.first()).toHaveValue("215");
  await page.getByText(/אישור ושמירה/).click();
  await expect(page.locator(".recent")).toContainText("חזה עוף ואורז");
  await page.locator(".recent button").click();
  await expect(page.locator("article").first().locator(".row")).toHaveCount(3);
  await expect(
    page.locator("article").first().locator(".breakdown"),
  ).toHaveCount(4);
  const editMeal = page.locator("article .edit-action").first();
  await editMeal.click();
  await page.locator(".editor .weight").first().fill("100");
  await page.getByText("ביטול", { exact: true }).click();
  await expect(page.locator("article").first()).toContainText("215g");
  await editMeal.click();
  await page.locator(".editor .weight").first().fill("100");
  await page.getByLabel("שם הארוחה").fill("ארוחת בדיקה");
  await page.getByText("+ הוספת מרכיב").click();
  await page.locator(".editor input[type=search]").last().fill("אורז מבושל");
  await page.locator(".editor .matches button").first().click();
  await page.getByText("שמירת שינויים").click();
  await expect(page.locator("article").first().locator(".row")).toHaveCount(4);
  await expect(page.locator("article").first()).toContainText("ארוחת בדיקה");
  await page.keyboard.press("Escape");
  await page.locator(".hamburger").click();
  await page.evaluate(
    () =>
      (sessionStorage.p = JSON.stringify({
        age: 50,
        height: 165,
        level: 0,
        sex: 1,
      })),
  );
  await page.getByText("מעקב וארוחות קודמות", { exact: true }).click();
  await expect(page.locator(".weight-tabs button")).toHaveCount(4);
  await page.locator(".weight-tabs button").first().click();
  await expect(page.locator(".weight-chart p").first()).toContainText("81.45");
  await page.fill("input[name=weight]", "82.35");
  await page.getByText("שמירת משקל", { exact: true }).click();
  await expect(page.getByText("המשקל נשמר", { exact: true })).toBeVisible();
  await expect(page.locator(".weight-chart .profile-offer")).toContainText(
    "1920",
  );
  await page.getByText("אישור עדכון קלוריות ומאקרו להיום").click();
  await expect(page.getByText("היעד והמאקרו עודכנו להיום")).toBeVisible();
  await page
    .locator(".history summary")
    .filter({ hasText: "ארוחת בדיקה" })
    .click();
  await page
    .locator(".history details[open]")
    .getByText(/הוספה לתאריך/)
    .click();
  await expect(page.locator(".recent")).toContainText("ארוחת בדיקה");
  await page.reload();
  await start();
  await field.fill(meal);
  await field.press("Enter");
  await expect(weights).toHaveCount(3);
  await expect(page.getByText("הבחירה הקבועה שלך")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await field.fill("200 גרם חזה עוף, 75 גרם מוצרבדיקה");
  await field.press("Enter");
  await expect(weights).toHaveCount(2);
  await expect(weights.last()).toHaveValue("75");
  await page.keyboard.press("Escape");
  await page.getByText("הזנה ידנית").click();
  await page.fill("input[name=name]", "יוגורט ביתי");
  await page.fill("input[name=grams]", "100");
  await page.fill("input[name=kcal]", "90");
  await page.fill("input[name=p]", "10");
  await page.fill("input[name=c]", "8");
  await page.fill("input[name=f]", "2");
  await page.getByText("שמירה כמוצר אישי וברקוד").click();
  await page.fill("input[name=alias]", "היוגורט שלי");
  await page.fill("input[name=barcode]", "4006381333931");
  await page.getByText("שמירה", { exact: true }).click();
  await page.reload();
  await start();
  for (const key of ["היוגורט שלי", "4006381333931"]) {
    await field.fill(key + " 125 גרם");
    await field.press("Enter");
    await expect(page.getByText(/אישור ושמירה/)).toContainText("113 kcal");
    await expect(page.locator(".chat form")).toContainText("תווית אישית");
    await page.keyboard.press("Escape");
  }
  await field.fill("1234567890123 100 גרם");
  await field.press("Enter");
  await expect(page.locator(".chat [role=alert]")).toContainText(
    "הברקוד לא נמצא",
  );
  await page.keyboard.press("Escape");
  await field.fill("");
  await page.evaluate(() =>
    Object.defineProperty(window, "BarcodeDetector", {
      configurable: true,
      value: class {
        async detect() {
          return [{ rawValue: "4006381333931" }];
        }
      },
    }),
  );
  const scan = page.waitForEvent("filechooser");
  await page.getByLabel("צילום או בחירת תמונה").click();
  await (await scan).setFiles("preview-home.png");
  await expect(field).toHaveValue("4006381333931 ");
  expect(await page.evaluate(() => sessionStorage.lastPrompt)).not.toContain(
    "עוף",
  );
  await page.locator(".hamburger").click();
  await page.locator("nav").getByText("הגדרות").click();
  await page.getByText("דיווחי תקלות · 30 יום").click();
  await expect(page.locator(".settings details[open]")).toContainText("3");
  await page.getByText("גיבוי ושחזור בענן").click();
  await page
    .locator(".settings input[type=file]")
    .setInputFiles({
      name: "sample.json",
      mimeType: "application/json",
      buffer: Buffer.from("invalid"),
    });
  await expect(page.getByText(/הפעולה לא הושלמה/)).toBeVisible();
  await page.getByText("English", { exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await page.keyboard.press("Escape");
  await page.locator(".hamburger").click();
  await page.locator("nav").getByText("Add to Home Screen").click();
  await page.getByText("Android", { exact: true }).click();
  await expect(page.locator("dialog ol")).toContainText("Chrome");
  await page.getByText("Apple", { exact: true }).click();
  await expect(page.locator("dialog ol")).toContainText("Safari");
  await page.keyboard.press("Escape");
  for (const width of [320, 768, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  expect(errors).toEqual([]);
} finally {
  await browser.close();
  server.httpServer.close();
}
