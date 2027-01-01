import { test } from "node:test";
import assert from "node:assert/strict";
import { feedback, weeksOf } from "../src/progress.ts";
import { offsetDay } from "../src/dayWindow.ts";
const p = { age: 30, height: 180, level: 0, sex: 0 };
const rows = (mode = 0, delta = 0) =>
  Array.from({ length: 30 }, (_, i) => ({
    date: offsetDay("2027-01-06", -i),
    mode,
    weight: 80 - delta * Math.floor(i / 7),
    goal: 2500,
    targets: [150, 250, 100],
    meals: [{ kcal: 2500 }],
  }));
const check = (d) => feedback(weeksOf(d), d[0], p);
test("calendar weeks cross years and omit missing days", () => {
  const d = rows();
  delete d[1].weight;
  d[0].weight = 86;
  const w = weeksOf(d);
  assert.equal(w[3].from, "2026-12-31");
  assert.equal(w[3].avg, 81);
  assert.equal(w[0].rows.length, 7);
  assert.equal(weeksOf([d[0]])[2].avg, undefined);
});
test("consistent plateau adjusts by goal, preserving the macro split", () => {
  const cut = check(rows());
  assert.equal(cut.kcal, 2400);
  assert.deepEqual(cut.targets, [144, 240, 96]);
  assert.equal(check(rows(1)), "steady");
  assert.equal(check(rows(2)).kcal, 2600);
  assert.equal(check(rows(3, 0.3)), "steady");
  assert.equal(check(rows(0, -0.4)), "steady");
  assert.equal(check(rows(0, -0.7)).kcal, 2600);
  assert.equal(check(rows(1, 0.35)).kcal, 2400);
  assert.equal(check(rows(4, 0.35)), "composition");
  assert.equal(check(rows(5)), "goal");
});
test("no repeated, noisy, sparse or unsupported suggestions", () => {
  const d = rows();
  assert.equal(feedback(weeksOf(d), d[0]), "profile");
  assert.equal(check(d.slice(0, 15)), "samples");
  d[0].goal = 2400;
  assert.equal(check(d), "changed");
  assert.equal(check(rows(1, 2)), "review");
  assert.equal(check(rows().map((r) => ({ ...r, meals: [] }))), "logs");
  assert.equal(
    check(rows().map((r) => ({ ...r, meals: [{ kcal: 1300 }] }))),
    "intake",
  );
  assert.equal(
    check(
      rows(1).map((r, i) => ({ ...r, weight: i >= 7 && i < 14 ? 80.5 : 80 })),
    ),
    "mixed",
  );
});
