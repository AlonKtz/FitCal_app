import test from "node:test";
import assert from "node:assert/strict";
import { weighedProduct } from "../src/nutrition.ts";
test("extract grams without removing product percentages", () => {
  for (const text of [
    "אכלתי 125.5 גרם של קוטג׳ 5%",
    "קוטג׳ 5% 125,5ג׳",
    "125.5g קוטג׳ 5%",
    "קוטג׳ 5% 125.5 גרמים",
  ])
    assert.deepEqual(weighedProduct(text), {
      weight: 125.5,
      query: "קוטג׳ 5%",
    });
  assert.equal(weighedProduct("חלב 3%"), undefined);
  assert.equal(weighedProduct("100 גרם אורז ו200 גרם עוף"), undefined);
});
import { matchFood } from "../src/nutrition.ts";
import { readFileSync } from "node:fs";
const foods = JSON.parse(readFileSync("public/foods-il.json", "utf8"));
test("plain products skip picker while explicit details win", () => {
  assert.match(matchFood(foods, "חזה עוף").preferred[0], /צלוי, נאכל ללא עור/);
  assert.match(matchFood(foods, "חזה עוף נא").preferred[0], /לא מבושל/);
  assert.equal(matchFood(foods, "קוטג׳").preferred[1], 95);
  assert.equal(matchFood(foods, "קוטג׳ 9%").preferred[1], 126);
});
test("PRO yogurt distinguishes fruit, remembers choice and respects percentages", () => {
  const first = matchFood(foods, "יוגורט PRO");
  assert.equal(first.options.length, 2);
  assert.equal(first.preferred, undefined);
  const fruit = matchFood(foods, "יוגורט פרו עם פרי").options[0];
  assert.equal(matchFood(foods, "יוגורט פרו", fruit[0]).preferred, fruit);
  assert.equal(matchFood(foods, "יוגורט פרו 2.9%", fruit[0]).options[0][1], 74);
});

import { weighedMeal } from "../src/nutrition.ts";
test("multiple weights preserve order, percentages and mixed placement", () => {
  assert.deepEqual(weighedMeal("200 גרם חזה עוף 150 גרם אורז וקוטג׳ 100 גרם"), [
    { query: "חזה עוף", weight: 200 },
    { query: "אורז", weight: 150 },
    { query: "קוטג׳", weight: 100 },
  ]);
  for (const text of [
    "אורז 100g קוטג 5% 125,5 גרם",
    "100g אורז ו125,5 גרם קוטג 5%",
    "אורז 100g, 125,5 גרם קוטג 5%",
  ]) {
    assert.deepEqual(weighedMeal(text), [
      { query: "אורז", weight: 100 },
      { query: "קוטג 5%", weight: 125.5 },
    ]);
  }
  assert.deepEqual(weighedMeal("100g 200g אורז"), []);
});
