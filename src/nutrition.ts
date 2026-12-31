export const splits = [
  [25, 45, 30],
  [30, 45, 25],
  [20, 55, 25],
];
export function grams(kcal: number, index: number) {
  return splits[index].map(
    (pct, i) => Math.round((kcal * pct) / (i === 2 ? 90 : 40)) / 10,
  );
}
export type Food = [string, number, number, number, number, string];
const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/['"׳״’]/g, "")
    .replace(/(\d)\s*אחוז(?:ים)?/g, "$1%")
    .replace(/[,%־-]/g, " ")
    .trim();
export function search(rows: Food[], query: string) {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return rows
    .filter((row) => {
      const name = normalize(row[0] + " " + row[5]);
      return terms.every((word) =>
        /^\d+(\.\d+)?$/.test(word)
          ? name.split(/\s+/).includes(word)
          : name.includes(word),
      );
    })
    .sort((a, b) => a[0].length - b[0].length);
}
let catalog: Promise<Food[]> | undefined;
export function loadCatalog() {
  return (catalog ??= fetch(import.meta.env.BASE_URL + "foods-il.json", {
    signal: AbortSignal.timeout(12000),
  })
    .then(async (r) => {
      if (!r.ok) throw Error("catalog");
      const rows = await r.json();
      if (!Array.isArray(rows) || !rows.length) throw Error("catalog");
      return rows as Food[];
    })
    .catch((e) => {
      catalog = undefined;
      throw e;
    }));
}
export function weighedProduct(text: string) {
  const matches = [
    ...text.matchAll(
      /(?<![\d.])(-?\d+(?:[.,]\d+)?)\s*(?:גרמים|גרם|גר['׳]?|ג['׳]?|grams?|gr|g)(?![\p{L}\d])/giu,
    ),
  ];
  if (matches.length !== 1) return;
  const weight = Number(matches[0][1].replace(",", "."));
  const query = text
    .replace(matches[0][0], " ")
    .replace(/^[\s,:]+|[\s.,!?:]+$/g, "")
    .replace(
      /^(?:(?:אכלתי|שתיתי|היום|בערך|כ|של|תוסיף|רשמתי|I ate|about|of)\s+)+/i,
      "",
    )
    .replace(/\s+של\s+/g, " ")
    .trim();
  if (query.length < 2) return;
  return { weight, query };
}
