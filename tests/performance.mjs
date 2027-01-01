import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { search, matchFood, validNutrition } from "../src/nutrition.ts";
import { groupMeals } from "../src/meals.ts";
import { weeksOf, feedback } from "../src/progress.ts";
import { offsetDay } from "../src/dayWindow.ts";
const rows = JSON.parse(
  readFileSync(new URL("../public/foods-il.json", import.meta.url)),
).filter(([, kcal, p, c, f]) => validNutrition({ kcal, p, c, f }));
const queries = [
  "גב",
  "גבינה",
  "גבינה 5%",
  "יו",
  "יוגורט פרו",
  "לחם",
  "אורז",
  "אורז מבושל",
  "חזה עוף",
  "קוטג׳",
  "ביצה",
  "חלב 3 אחוז",
  "תפוח",
  "טונה",
  "יוגורט 1.5%",
  "עוף",
  "שמן",
  "לאקיים",
  "מים",
  "פסטה מבושלת",
];
const days = Array.from({ length: 30 }, (_, i) => ({
  date: offsetDay("2026-12-31", -i),
  weight: 80,
  goal: 2200,
  mode: 1,
  meals: Array.from({ length: 50 }, (_, j) => ({
    name: "test",
    id: String(j),
    grams: 100,
    kcal: 44,
    p: 1,
    c: 2,
    f: 1,
  })),
}));
function run(label, n, fn) {
  const times = [];
  let count = 0;
  for (let i = 0; i < n; i++) {
    const start = performance.now();
    count += fn(i);
    times.push(performance.now() - start);
  }
  const sum = times.reduce((a, b) => a + b, 0);
  times.sort((a, b) => a - b);
  console.log(label, {
    n,
    count,
    totalMs: +sum.toFixed(2),
    p95ms: +times[Math.ceil(n * 0.95) - 1].toFixed(3),
  });
}
run("cold", 1, () => search(rows, "גבינה").length);
run("search", 400, (i) => search(rows, queries[i % queries.length]).length);
run("meal", 100, () =>
  ["חזה עוף", "אורז", "יוגורט פרו", "קוטג 5%", "לחם"].reduce(
    (s, q) => s + matchFood(rows, q).options.length,
    0,
  ),
);
run("history", 300, () =>
  days.reduce((s, d) => s + groupMeals(d.meals).length, 0),
);
run("trend", 2000, () => feedback(weeksOf(days), days[0]).length);
console.log(
  "catalog",
  rows.length,
  createHash("sha256")
    .update(JSON.stringify(queries.map((q) => search(rows, q))))
    .digest("hex"),
);
