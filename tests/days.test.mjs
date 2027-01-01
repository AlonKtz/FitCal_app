import test from "node:test";
import assert from "node:assert/strict";
import { DayWindow, offsetDay } from "../src/dayWindow.ts";
import { maintenance } from "../src/calculations.ts";
import { empty } from "../src/store.ts";
test("day window primes neighbours, deduplicates pending reads and keeps revision object identity", async () => {
  const date = "2027-01-01";
  const calls = [];
  const cache = new DayWindow(async (key) => {
    calls.push(key);
    return empty(key);
  });
  cache.warm(date, "2027-01-03");
  const prior = await cache.get("2026-12-31");
  assert.equal(cache.peek("2026-12-31"), prior);
  assert.deepEqual(calls, ["2026-12-31", "2027-01-02"]);
  const saved = { ...empty(date), goal: 2000 };
  cache.saved(saved);
  assert.equal(cache.peek(date), saved);
  assert.equal(cache.peek("2027-01-02"), undefined);
  assert.equal(offsetDay("2024-03-01", -1), "2024-02-29");
});
test("late reads cannot overwrite a newly saved day", async () => {
  let finish;
  const cache = new DayWindow(() => new Promise((r) => (finish = r)));
  const date = "2026-10-11",
    pending = cache.get(date);
  const saved = { ...empty(date), goal: 1900 };
  cache.saved(saved);
  finish(empty(date));
  await pending;
  assert.equal(cache.peek(date), saved);
});
test("adult EER estimates require complete inputs", () => {
  assert.equal(maintenance(0, 0, 30, 180, 80), 2726);
  assert.equal(
    maintenance(1, 2, 40, 165, 65),
    Math.round(710.25 - 7.01 * 40 + 6.54 * 165 + 12.34 * 65),
  );
  assert.equal(maintenance(0, 1, 18, 175, 70), undefined);
  assert.equal(maintenance(0, -1, 30, 175, 70), undefined);
});

test("ordinary saves keep tomorrow hot, but edited targets invalidate it", async () => {
  const d = "2026-12-15",
    next = offsetDay(d, 1);
  let reads = 0;
  const cache = new DayWindow(async (date) => {
    reads++;
    return empty(date);
  });
  const current = await cache.get(d);
  await cache.get(next);
  cache.saved({ ...current, steps: 400 });
  await cache.get(next);
  assert.equal(reads, 2);
  cache.saved({ ...current, targets: [10, 20, 30] });
  await cache.get(next);
  assert.equal(reads, 3);
});
