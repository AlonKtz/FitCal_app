import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { matchFood, validNutrition, unusualEnergy } from "../src/nutrition.ts";
import { draft, applyEdit, validDraft, replaceFood } from "../src/edit.ts";
import { groupMeals } from "../src/meals.ts";
const rows = JSON.parse(readFileSync("public/foods-il.json", "utf8"));
test("weights scale full precision macros without duplicating adjacent meals", () => {
  const id = crypto.randomUUID();
  const m = {
    id: id + "-0",
    name: "חזה עוף",
    grams: 200,
    p: 60.2,
    c: 0,
    f: 7.6,
    kcal: 320,
  };
  const other = { ...m, id: crypto.randomUUID() };
  const day = { meals: [other, m] };
  const d = draft(m);
  d.grams = "125.5";
  applyEdit(day, [m], [d], "בדיקה");
  assert.equal(day.meals[0], other);
  assert.equal(day.meals.length, 2);
  assert.ok(Math.abs(day.meals[1].p - 37.7755) < 1e-8);
  assert.equal(day.foodChoices, undefined);
  const swap = replaceFood(d, matchFood(rows, "אורז מבושל").preferred, "אורז");
  applyEdit(day, [m], [swap], "");
  assert.equal(day.foodChoices[0].lookup, "אורז");
  assert.ok(Math.abs(day.meals[1].kcal - 163.15) < 1e-8);
  assert.equal(groupMeals(day.meals).length, 2);
  assert.equal(validDraft({ ...d, grams: "0" }), false);
  assert.throws(() => applyEdit(day, [m], [], ""));
});
test("Israeli plain staple variants stay separate by preparation", () => {
  for (const [q, kcal] of [
    ["פסטה מבושלת", 157],
    ["פסטה יבשה", 371],
    ["עדשים מבושלות", 115],
    ["עדשים יבשות", 338],
    ["קינואה אחרי בישול", 140],
    ["קינואה לפני בישול", 368],
    ["כוסמת מבושלת", 92],
    ["בורגול יבש", 342],
  ]) {
    assert.equal(matchFood(rows, q).preferred?.[1], kcal, q);
  }
  const raw = matchFood(rows, "חזה עוף נא").preferred;
  assert.notEqual(matchFood(rows, "חזה עוף מבושל", raw[0]).preferred, raw);
  assert.ok(
    !matchFood(rows, "קוטג 5%").options.some((r) => r[0].includes("0.5%")),
  );
});
test("guard impossible portions and flag inconsistent energy without rewriting data", () => {
  assert.ok(!validNutrition({ p: 70, c: 60, f: 0, kcal: 520 }));
  assert.ok(unusualEnergy({ kcal: 100, p: 50, c: 0, f: 0 }));
  assert.ok(!unusualEnergy({ kcal: 160, p: 30.1, c: 0, f: 3.8 }));
});
import { activityEnergy, targetFromMaintenance } from "../src/calculations.ts";
test("net activity excludes resting energy and invalid durations", () => {
  assert.equal(activityEnergy(0, 80, 30), 112);
  assert.equal(activityEnergy(1, 70, 60), 525);
  assert.equal(activityEnergy(0, 80, -10), undefined);
  assert.equal(activityEnergy(0, 80, 1500), undefined);
});
test("maintenance math respects cut and bulk direction", () => {
  assert.equal(targetFromMaintenance(2000, 10, -1), 1800);
  assert.equal(targetFromMaintenance(2000, 0, 0), 2000);
  assert.equal(targetFromMaintenance(2000, 5, 1), 2100);
  assert.equal(targetFromMaintenance(2000, 100, -1), undefined);
});
import { barcode, encodeLabel, decodeLabel } from "../src/labels.ts";
test("personal labels round-trip, reject invalid values and validate identifier digits", () => {
  assert.equal(barcode("4006381333931"), true);
  assert.equal(barcode("4006381333932"), false);
  assert.equal(barcode("00000000"), false);
  assert.deepEqual(
    decodeLabel(encodeLabel("אישי", [90, 10, 8, 2])).slice(0, 5),
    ["אישי", 90, 10, 8, 2],
  );
  assert.equal(decodeLabel("label:v1:[1]"), undefined);
  assert.throws(() => encodeLabel("אישי", [900, 110, 0, 0]));
});
