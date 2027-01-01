export type Meal = {
  title?: string;
  source?: "catalog" | "label" | "estimate";
  lookup?: string;
  id: string;
  name: string;
  grams: number;
  kcal: number;
  p: number;
  c: number;
  f: number;
};
export type Day = {
  weight?: number;
  foodChoices?: { lookup: string; product: string }[];
  foodChoice?: { lookup: string; product: string };
  date: string;
  goal: number;
  mode: number;
  steps: number;
  active: number;
  targets: number[];
  meals: Meal[];
};
export const empty = (date: string): Day => ({
  date,
  goal: 0,
  mode: 5,
  steps: 0,
  active: 0,
  targets: [0, 0, 0],
  meals: [],
});
export function validate(d: Day) {
  const valid = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1e7;
  if (
    typeof d.date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(d.date) ||
    !Number.isFinite(Date.parse(d.date)) ||
    new Date(d.date).toISOString().slice(0, 10) !== d.date ||
    !Number.isInteger(d.mode) ||
    d.mode < 0 ||
    d.mode > 5 ||
    (d.weight !== undefined &&
      (!Number.isFinite(d.weight) || d.weight < 1 || d.weight > 700)) ||
    !Array.isArray(d.targets) ||
    d.targets.length !== 3 ||
    ![...d.targets, d.steps, d.active, d.goal].every(valid) ||
    !Array.isArray(d.meals) ||
    d.meals.length > 500 ||
    new Set(d.meals.map((m) => m.id)).size !== d.meals.length ||
    !d.meals.every(
      (m) =>
        typeof m.id === "string" &&
        m.id.trim().length > 0 &&
        m.id.length <= 128 &&
        typeof m.name === "string" &&
        m.name.trim() &&
        m.name.length <= 100 &&
        (m.title === undefined ||
          (typeof m.title === "string" && m.title.length <= 60)) &&
        (m.lookup === undefined ||
          (typeof m.lookup === "string" && m.lookup.length <= 256)) &&
        (m.source === undefined ||
          ["catalog", "label", "estimate"].includes(m.source)) &&
        [m.grams, m.kcal, m.p, m.c, m.f].every(valid),
    )
  )
    throw Error("invalid");
  return d;
}
export function add(d: Day, m: Meal) {
  if (!d.meals.some((x) => x.id === m.id)) d.meals.unshift(m);
}
export const total = (d: Day, key: "kcal" | "p" | "c" | "f") =>
  d.meals.reduce((n, m) => n + m[key], 0);
