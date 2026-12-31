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
    .replace(/[,%%-]/g, " ")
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
