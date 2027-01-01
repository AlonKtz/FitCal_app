import { execFileSync } from "node:child_process";
import { randomUUID, createHmac } from "node:crypto";
import { chromium, expect } from "@playwright/test";
import { preview } from "vite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const endpoint = "http://127.0.0.1:3777";
const local = "http://127.0.0.1:4178";
const secret = randomUUID() + randomUUID();
const encode = (x) => Buffer.from(JSON.stringify(x)).toString("base64url");
function token(actor) {
  const data =
    encode({ alg: "HS256", typ: "JWT" }) +
    "." +
    encode({
      sub: actor.id,
      role: "authenticated",
      session_id: actor.sid,
      exp: Math.floor(Date.now() / 1000) + 600,
    });
  return (
    data + "." + createHmac("sha256", secret).update(data).digest("base64url")
  );
}
export async function cloudRun(actors, port, password) {
  if (process.env.GITHUB_ACTIONS !== "true" || process.platform !== "linux")
    throw Error("Requires disposable Linux Actions runner");
  const env = {
    ...process.env,
    PGRST_SERVER_HOST: "127.0.0.1",
    PGRST_SERVER_PORT: "3777",
    PGRST_DB_URI:
      "postgres://postgres:" + password + "@127.0.0.1:" + port + "/postgres",
    PGRST_DB_ANON_ROLE: "anon",
    PGRST_JWT_SECRET: secret,
  };
  const name = "fitcal-" + randomUUID();
  const docker = (...args) =>
    execFileSync("docker", args, { env, stdio: "inherit" });
  docker(
    "run",
    "-d",
    "--rm",
    "--network=host",
    "--name",
    name,
    ...Object.keys(env)
      .filter((k) => k.startsWith("PGRST_"))
      .flatMap((k) => ["-e", k]),
    "postgrest/postgrest:v12.2.3",
  );
  let browser, server;
  try {
    for (let i = 0; i < 50; i++) {
      if (
        await fetch(endpoint + "/")
          .then((r) => r.ok)
          .catch(() => false)
      )
        break;
      await new Promise((r) => setTimeout(r, 400));
    }
    const times = [];
    const request = async (actor, path, method = "GET", body) => {
      const start = performance.now();
      const response = await fetch(endpoint + path, {
        method,
        headers: {
          Authorization: "Bearer " + token(actor),
          "Content-Type": "application/json",
        },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
      });
      const result = await response.text();
      times.push(performance.now() - start);
      if (!response.ok)
        throw Error(response.status + " " + result.slice(0, 180));
      return result ? JSON.parse(result) : null;
    };
    await Promise.all(
      actors.map(async (actor) => {
        for (let i = 0; i < 100; i++) {
          if (i % 10 === 0)
            await request(actor, "/fitcal_days?day=eq.2026-12-31", "PATCH", {
              revision: 2 + i / 10,
            });
          else {
            const result = await request(
              actor,
              "/fitcal_days?day=eq.2026-12-31&select=user_id,data,revision",
            );
            assert.equal(result.length, 1);
            assert.equal(result[0].user_id, actor.id);
            assert.equal(result[0].revision, 2 + Math.floor(i / 10));
          }
        }
      }),
    );
    console.log(
      "HTTP",
      times.length,
      "p95 ms",
      times
        .sort((a, b) => a - b)
        [Math.ceil(times.length * 0.95) - 1].toFixed(2),
    );
    server = await preview({
      preview: { host: "127.0.0.1", port: 4178, strictPort: true },
    });
    browser = await chromium.launch({ channel: "chrome" });
    const target = readFileSync("src/cloud.ts", "utf8").match(
      /https:\/\/[a-z]+\.supabase\.co/,
    )[0];
    const key = "sb-" + new URL(target).hostname.split(".")[0] + "-auth-token";
    await Promise.all(
      actors.slice(0, 4).map(async (actor, i) => {
        const page = await browser.newPage({
          viewport: { width: 390, height: 844 },
        });
        page.setDefaultTimeout(9000);
        page.on("pageerror", (e) => console.error(e.message));
        await page.route("**/*", async (route) => {
          const req = route.request(),
            url = new URL(req.url());
          if (url.origin === local) return route.continue();
          if (url.origin !== target || !url.pathname.startsWith("/rest/v1/"))
            return route.abort();
          const headers = {
            "access-control-allow-origin": local,
            "access-control-allow-headers": "*",
            "access-control-allow-methods": "GET,POST,PATCH,OPTIONS",
            "access-control-allow-credentials": "true",
          };
          if (req.method() === "OPTIONS")
            return route.fulfill({ status: 204, headers });
          const response = await route.fetch({
            url: endpoint + url.pathname.slice(8) + url.search,
            maxRedirects: 0,
          });
          await route.fulfill({
            response,
            headers: { ...response.headers(), ...headers },
          });
        });
        await page.addInitScript(
          ({ key, id, jwt }) =>
            localStorage.setItem(
              key,
              JSON.stringify({
                user: { id },
                access_token: jwt,
                refresh_token: "synthetic",
                token_type: "bearer",
                expires_at: Math.floor(Date.now() / 1000) + 600,
              }),
            ),
          { key, id: actor.id, jwt: token(actor) },
        );
        await page.goto(local + "/FitCal_app/?cloud");
        await expect(page.locator(".weight-card")).toContainText(
          String(75 + i) + " kg",
        );
        await page.locator(".activity").first().click();
        await page.fill("input[name=steps]", String(9100 + i));
        await page.locator("dialog button.primary").click();
        await expect(page.locator("dialog")).not.toBeVisible();
        await page.reload();
        await expect(page.locator("button.activity")).toContainText(
          (9100 + i).toLocaleString("en-US"),
        );
        await page.locator(".pill").click();
        await page.getByText("איך לחשב את היעד שלי?").click();
        await expect(page.getByLabel("משקל בק״ג")).toHaveValue(String(75 + i));
        await page.getByLabel("מין לחישוב").selectOption("0");
        await page.getByLabel("גיל", { exact: true }).fill(String(30 + i));
        await page.getByLabel("גובה בס״מ").fill("180");
        await page.getByLabel("רמת פעילות בשגרה").selectOption("0");
        await page.getByText("שמירת פרופיל בענן").click();
        await page.getByText("הפרופיל שמור בענן").waitFor();
        await page.keyboard.press("Escape");
        await page.locator(".pill").click();
        await page.getByText("איך לחשב את היעד שלי?").click();
        await expect(page.getByLabel("גיל", { exact: true })).toHaveValue(
          String(30 + i),
        );
        await page.keyboard.press("Escape");
        await page.getByLabel("יום קודם").click();
        await expect(page.locator("button.activity")).toBeVisible();
        await page.getByLabel("יום הבא").click();
        await expect(page.locator("button.activity")).toContainText(
          (9100 + i).toLocaleString("en-US"),
        );
      }),
    );
    console.log(
      "PASS four isolated browser sessions saved and reloaded through PostgREST",
    );
  } finally {
    await browser?.close();
    await server?.httpServer.close();
    docker("stop", "-t", "2", name);
  }
}
