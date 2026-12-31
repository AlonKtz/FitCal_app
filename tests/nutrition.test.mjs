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
