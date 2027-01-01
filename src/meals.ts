import type { Meal } from "./store.ts";
export function groupMeals(rows: Meal[]) {
  const groups = new Map<string, Meal[]>();
  for (const m of rows) {
    // Chat submissions already share a UUID followed by the ingredient index.
    const key = m.id.replace(/^([a-f0-9-]{36})-\d+$/i, "$1");
    const group = groups.get(key);
    if (group) group.push(m);
    else groups.set(key, [m]);
  }
  return Array.from(groups, ([id, items]) => {
    if (items.length > 1) items.reverse();
    const totals = { kcal: 0, p: 0, c: 0, f: 0 };
    for (const m of items) {
      totals.kcal += m.kcal;
      totals.p += m.p;
      totals.c += m.c;
      totals.f += m.f;
    }
    return { id, items, ...totals };
  });
}
export function mealTitle(items: Meal[], en: boolean) {
  if (items[0]?.title) return items[0].title;
  const names = Array.from(
    new Set(
      items.map(({ name }) => {
        if (/בשר עוף, חזה|חזה עוף/.test(name))
          return en ? "Chicken breast" : "חזה עוף";
        if (/^אורז(?: |,|$)/.test(name)) return en ? "Rice" : "אורז";
        if (name.includes("קוטג")) return en ? "Cottage cheese" : "קוטג׳";
        return name.split(",")[0].trim().split(/\s+/).slice(0, 4).join(" ");
      }),
    ),
  );
  const sauce = names.find((n) => /^(רוטב|sauce)/i.test(n));
  const main = names.filter((n) => n !== sauce);
  if (!main.length) return names[0];
  const base = main.slice(0, 2).join(en ? " and " : " ו");
  const extra = main.length - 2;
  return (
    base +
    (sauce ? (en ? " with " : " עם ") + sauce : "") +
    (extra > 0 ? " +" + extra : "")
  );
}
export const precision = (n: number) => Number(n.toFixed(1));
