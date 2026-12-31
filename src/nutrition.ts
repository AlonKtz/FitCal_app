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
  const rank = (row: Food) => {
    const name = normalize(row[0]).replace(/\s+/g, " ");
    if (name === terms.join(" ")) return 0;
    if (name.split(" ")[0] === terms[0]) return 1;
    if (terms.every((w) => name.split(" ").includes(w))) return 2;
    return 3;
  };
  return rows
    .filter((row) => {
      const name = normalize(row[0] + " " + row[5]);
      if (
        terms.includes("מבושל") &&
        !terms.includes("לא") &&
        name.includes("לא מבושל")
      )
        return false;
      return terms.every((word) =>
        /^\d+(\.\d+)?$/.test(word)
          ? name.split(/\s+/).includes(word)
          : name.includes(word),
      );
    })
    .sort((a, b) => rank(a) - rank(b) || a[0].length - b[0].length);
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
const quantity =
  /(?<![\d.])(-?\d+(?:[.,]\d+)?)\s*(?:גרמים|גרם|גר['׳]?|ג['׳]?|grams?|gr|g)(?![\p{L}\d])/giu;
export function weighedMeal(text: string) {
  const grams = [...text.matchAll(quantity)];
  if (!grams.length) return;
  if (grams.length === 1) {
    const one = weighedProduct(text);
    return one ? [one] : undefined;
  }
  if (grams.length > 20) return [];
  const parts = [];
  let start = 0;
  for (let i = 1; i < grams.length; i++) {
    const prev = grams[i - 1],
      end = prev.index! + prev[0].length;
    const gap = text.slice(end, grams[i].index);
    const sep = gap.match(
      /[,;+\n]\s*(?:ו(?!ניל|פל)|and\s+)?|\s+and\s+|\s+ו(?!ניל|פל)/i,
    );
    const prefix = !weighedProduct(text.slice(start, end));
    const cut = sep ? end + sep.index! : prefix ? grams[i].index! : end;
    const item = weighedProduct(text.slice(start, cut));
    if (!item) return [];
    parts.push(item);
    start = cut + (sep?.[0].length ?? 0);
  }
  const last = weighedProduct(text.slice(start));
  return last ? [...parts, last] : [];
}
export function weighedProduct(text: string) {
  const matches = [...text.matchAll(quantity)];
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

// Resolve common defaults only when the user did not specify a conflicting variant.
export function foodKey(query: string) {
  return normalize(query)
    .split(/\s+/)
    .map((w) => (w === "pro" ? "פרו" : w === "yogurt" ? "יוגורט" : w))
    .sort()
    .join(" ");
}
export function matchFood(rows: Food[], query: string, saved?: string | null) {
  const result = candidates(rows, query);
  const remembered = result.options.find((r) => r[0] === saved);
  return { ...result, preferred: remembered ?? result.preferred };
}
function candidates(rows: Food[], query: string) {
  const q = normalize(query).replace(/\s+/g, " ");
  if (
    /^אורז( (לבן|מלא|נא|יבש|חי|לא מבושל|לפני בישול|אחרי בישול|מבושל))*$/.test(q)
  ) {
    const raw = /נא|יבש|חי|לא מבושל|לפני בישול/.test(q);
    const cooked = !raw && /מבושל|אחרי בישול/.test(q);
    const options = rows.filter(
      ([n]) =>
        /^אורז[ ,]/.test(n) &&
        (!q.includes("מלא") || n.includes("מלא")) &&
        (!q.includes("לבן") || n.includes("לבן")) &&
        (!raw || n.includes("לא מבושל")) &&
        (!cooked || (n.includes("מבושל") && !n.includes("לא מבושל"))),
    );
    return {
      options,
      preferred:
        q === "אורז"
          ? undefined
          : options.find(
              ([n]) =>
                n.includes(q.includes("מלא") ? "מלא" : "לבן") &&
                !n.includes("מהירה") &&
                (raw || (n.includes("מבושל") && !n.includes("לא מבושל"))),
            ),
    };
  }
  const words = q.split(" ");
  if (
    words.includes("קוטג") &&
    words.every((w) =>
      /^(קוטג|גבינת|שומן|תנובה|שטראוס|טרה|סקי|עם|זיתים|רגיל|רגילה|\d+(\.\d+)?)$/.test(
        w,
      ),
    )
  ) {
    const options = search(rows, q.replace(/רגילה?/g, "")).filter((r) =>
      r[0].startsWith("גבינת קוטג"),
    );
    const preferred =
      options.find(
        (r) =>
          !r[0].includes("זיתים") &&
          r[0].includes(" 5%") &&
          r[0].includes("תנובה"),
      ) ??
      options.find((r) => !r[0].includes("זיתים") && r[0].includes("תנובה")) ??
      options.find((r) => !r[0].includes("זיתים"));
    return { options, preferred };
  }
  if (
    /^חזה עוף( (נא|חי|לפני בישול|לא מבושל|מבושל|צלוי|בגריל|ללא עור|עם עור|אחרי בישול))*$/.test(
      q,
    )
  ) {
    const raw = / נא$| נא | חי|לפני בישול|לא מבושל/.test(q);
    const prep = raw
      ? "לא מבושל"
      : q.includes("מבושל")
        ? "מבושל,"
        : q.includes("בגריל") && q.includes("עם עור")
          ? "בגריל,"
          : "צלוי,";
    const options = rows.filter(
      (r) => r[0].startsWith("בשר עוף, חזה,") && /ללא עצם|לא מבושל/.test(r[0]),
    );
    const preferred = options.find(
      (r) =>
        r[0].includes(prep) &&
        (raw || !r[0].includes("לא מבושל")) &&
        r[0].includes(q.includes("עם עור") ? "עם עור" : "ללא עור"),
    );
    return { options, preferred };
  }
  if (
    (words.includes("יוגורט") ||
      words.includes("דנונה") ||
      words.includes("yogurt")) &&
    words.some((w) => ["פרו", "pro", "חלבון"].includes(w))
  ) {
    const terms = words
      .filter(
        (w) =>
          ![
            "יוגורט",
            "yogurt",
            "פרו",
            "pro",
            "חלבון",
            "רגיל",
            "טבעי",
            "לבן",
            "plain",
            "עם",
            "בטעם",
          ].includes(w),
      )
      .map((w) => (["פירות", "fruit"].includes(w) ? "פרי" : w));
    const options = search(
      rows,
      ["יוגורט", "חלבון", ...terms].join(" "),
    ).filter(
      (r) =>
        r[0].includes(" פרו,") &&
        (!/טבעי|רגיל|לבן|plain/.test(q) || !r[0].includes("עם פרי")),
    );
    return {
      options,
      preferred: undefined,
    };
  }
  return { options: search(rows, q), preferred: undefined };
}
