import test from "node:test";
import assert from "node:assert/strict";
import { empty, validate } from "../src/store.ts";
import { loadDay, writeDay, owner, client } from "../src/cloud.ts";

const date = "2026-05-01";
const day = empty(date);
const reply = (data, status = 200) => Response.json(data, { status });
test("reject invalid calendar dates, unsafe quantities and duplicate ids", () => {
  for (const patch of [
    { date: "2026-02-29" },
    { date: "2026-13-01" },
    { steps: -1 },
    { goal: Infinity },
    { targets: [0, 0, "1"] },
  ])
    assert.throws(() => validate({ ...day, ...patch }));
  const meal = { name: "sample", id: "1", grams: 5, kcal: 2, p: 0, c: 0, f: 0 };
  assert.throws(() => validate({ ...day, meals: [meal, meal] }));
  assert.throws(() => validate({ ...day, meals: [{ ...meal, id: " " }] }));
});
test("cloud gate distinguishes no permission from service errors", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async () => reply([]));
  assert.equal(await owner(), false);
  mock.mock.mockImplementation(async () => reply({ message: "denied" }, 403));
  await assert.rejects(owner());
  await assert.rejects(loadDay(date));
});
test("two clients reading the same revision cannot silently overwrite a newer entry", async (t) => {
  let row = { day: date, revision: 1, data: day };
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (init.method === "GET") return reply([row]);
    assert.equal(init.method, "PATCH");
    const params = new URL(url).searchParams;
    assert.equal(params.get("day"), "eq." + date);
    if (params.get("revision") !== "eq." + row.revision) return reply([]);
    row = { ...row, ...JSON.parse(init.body) };
    return reply({ revision: row.revision });
  });
  const [a, b] = await Promise.all([loadDay(date), loadDay(date)]);
  await writeDay(a, (d) => (d.steps = 250));
  await assert.rejects(
    writeDay(b, (d) => (d.steps = 500)),
    /conflict/,
  );
  assert.equal((await loadDay(date)).steps, 250);
  assert.equal(a.steps, 0);
});
test("reject cross-day responses and invalid revision", async (t) => {
  for (const patch of [{ day: "2026-04-30" }, { revision: 0 }]) {
    t.mock.method(globalThis, "fetch", async () =>
      reply([{ day: date, data: day, revision: 1, ...patch }]),
    );
    await assert.rejects(loadDay(date), /invalid/);
  }
});
test("new day inherits goals only, duplicate insert fails closed", async (t) => {
  t.mock.method(globalThis, "fetch", async (_, init) =>
    init.method === "GET"
      ? reply([
          { day: date, revision: 1, data: { ...day, goal: 2200, steps: 500 } },
        ])
      : reply({ code: "23505" }, 409),
  );
  const next = await loadDay("2026-05-02");
  assert.equal(next.goal, 2200);
  assert.equal(next.steps, 0);
  await assert.rejects(
    writeDay(next, (d) => (d.steps = 1)),
    /conflict/,
  );
});
