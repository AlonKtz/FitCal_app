import test from "node:test";
import assert from "node:assert/strict";
import { handle, parseMeal } from "../supabase/functions/meal/handler.mjs";
const env = { get: (k) => k };
const body = { text: "אורז", id: crypto.randomUUID() };
test("Gemini may select only a defined split", async () => {
  for (const index of [1, 9]) {
    const result = await handle(
      request({ ...body, task: "split", mode: 0 }),
      env,
      async (url) =>
        url.endsWith("reserve_fitcal_call")
          ? Response.json(true)
          : Response.json({
              candidates: [
                { content: { parts: [{ text: JSON.stringify({ index }) }] } },
              ],
            }),
    );
    assert.equal(result.status, index === 1 ? 200 : 502);
  }
});
const request = (
  value = body,
  origin = "https://alonktz.github.io",
  token = "Bearer fake",
) =>
  new Request("https://test.invalid", {
    method: "POST",
    headers: {
      origin,
      authorization: token,
      "content-type": "application/json",
    },
    body: JSON.stringify(value),
  });
test("no upstream call for missing credentials, bad origin or excessive payload", async () => {
  let count = 0;
  for (const [req, code] of [
    [request(body, "https://foreign.invalid"), 403],
    [request(body, undefined, ""), 401],
    [request({ ...body, image: "x".repeat(1500001) }), 413],
    [request({ ...body, text: "x".repeat(2001) }), 400],
    [request({ ...body, image: "data:image/svg+xml,foo" }), 400],
  ]) {
    assert.equal((await handle(req, env, () => count++)).status, code);
  }
  assert.equal(count, 0);
});
test("denial and quota stop inference", async () => {
  for (const [status, want] of [
    [403, 403],
    [200, 429],
    [500, 503],
  ]) {
    let calls = 0;
    const result = await handle(request(), env, async () => {
      calls++;
      return Response.json(false, { status });
    });
    assert.equal(calls, 1);
    assert.equal(result.status, want);
  }
});
const food = { name: "rice", grams: 125, kcal: 160, p: 2, c: 35, f: 1 };
test("only meal data passed to Gemini, malformed results rejected", async () => {
  const result = await handle(
    request({ ...body, image: "/9j/AA==", email: "private" }),
    env,
    async (url, init) => {
      if (url.endsWith("reserve_fitcal_call")) return Response.json(true);
      assert.ok(!init.body.includes("private"));
      assert.ok(!init.headers.authorization);
      assert.ok(init.body.includes("image/jpeg"));
      return Response.json({
        candidates: [
          {
            content: {
              parts: [{ text: JSON.stringify({ reply: "ok", items: [food] }) }],
            },
          },
        ],
      });
    },
  );
  assert.deepEqual(await result.json(), { reply: "ok", items: [food] });
  for (const grams of [0, -1, NaN, "10"])
    assert.throws(() =>
      parseMeal({ reply: "ok", items: [{ ...food, grams }] }),
    );
});
