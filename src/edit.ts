import type { Meal, Day } from "./store.ts";
import { encodeLabel } from "./labels.ts";
import { validNutrition } from "./nutrition.ts";
import type { Food } from "./nutrition.ts";
export const nutrients = ["kcal", "p", "c", "f"] as const;
export function draft(m: Meal) {
  const divisor = m.grams > 0 ? m.grams / 100 : 1;
  return {
    id: m.id,
    name: m.name,
    grams: String(m.grams || ""),
    source: m.source,
    lookup: m.lookup,
    remember: false,
    choice: "",
    values: nutrients.map((k) => String(Number((m[k] / divisor).toFixed(10)))),
  };
}
export type Draft = ReturnType<typeof draft>;
export function replaceFood(d: Draft, food: Food, lookup: string): Draft {
  return {
    ...d,
    name: food[0].slice(0, 100),
    lookup,
    remember: false,
    choice: food[0],
    source: "catalog",
    values: nutrients.map((_, i) => String(food[i + 1])),
  };
}
export function calculate(d: Draft) {
  const [kcal, p, c, f] = d.values.map(Number),
    grams = Number(d.grams);
  const scale = grams / 100;
  return {
    id: d.id,
    name: d.name.trim(),
    grams,
    source: d.source,
    lookup: d.lookup,
    kcal: kcal * scale,
    p: p * scale,
    c: c * scale,
    f: f * scale,
  };
}
export function validDraft(d: Draft) {
  const [kcal, p, c, f] = d.values.map(Number);
  return (
    !!d.name.trim() &&
    Number(d.grams) > 0 &&
    Number(d.grams) <= 10000 &&
    d.values.every(
      (v) => v.trim() !== "" && Number.isFinite(Number(v)) && Number(v) >= 0,
    ) &&
    validNutrition({ kcal, p, c, f })
  );
}
export function applyEdit(
  day: Day,
  original: Meal[],
  drafts: Draft[],
  title: string,
) {
  if (!drafts.length || !drafts.every(validDraft)) throw Error("invalid");
  const ids = new Set(original.map((m) => m.id));
  const index = day.meals.findIndex((m) => ids.has(m.id));
  if (index < 0 || day.meals.filter((m) => ids.has(m.id)).length !== ids.size)
    throw Error("conflict");
  const items = drafts.map((d) => ({
    ...calculate(d),
    title: title.trim() || undefined,
  }));
  day.meals = day.meals.filter((m) => !ids.has(m.id));
  day.meals.splice(index, 0, ...items.reverse());
  const choices = drafts.flatMap((d) =>
    d.remember && d.lookup
      ? [
          {
            lookup: d.lookup,
            product: encodeLabel(d.name, d.values.map(Number)),
          },
        ]
      : d.choice && d.lookup
        ? [{ lookup: d.lookup, product: d.choice }]
        : [],
  );
  if (choices.length) day.foodChoices = choices;
}
