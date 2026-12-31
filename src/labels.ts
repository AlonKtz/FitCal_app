import { type Food, validNutrition } from "./nutrition.ts";
export const labelPrefix = "label:v1:";
export function encodeLabel(name: string, values: number[]) {
  const [kcal, p, c, f] = values;
  if (
    !validNutrition({ kcal, p, c, f }) ||
    !name.trim() ||
    name.length > 100 ||
    values.length !== 4
  )
    throw Error("nutrition");
  const product =
    labelPrefix +
    JSON.stringify([name.trim(), ...values.map((n) => +n.toFixed(8))]);
  if (product.length > 256) throw Error("nutrition");
  return product;
}
export function decodeLabel(s?: string): Food | undefined {
  if (!s?.startsWith(labelPrefix)) return;
  try {
    const [name, kcal, p, c, f, ...more] = JSON.parse(
      s.slice(labelPrefix.length),
    );
    if (
      !more.length &&
      typeof name === "string" &&
      name.trim() &&
      name.length <= 100 &&
      validNutrition({ kcal, p, c, f })
    )
      return [name, kcal, p, c, f, labelPrefix];
  } catch {}
}
export function barcode(code: string) {
  if (!/^(?:\d{8}|\d{12,14})$/.test(code) || /^0+$/.test(code)) return false;
  return (
    [...code]
      .reverse()
      .reduce((sum, n, i) => sum + Number(n) * (i % 2 ? 3 : 1), 0) %
      10 ===
    0
  );
}
export function detector() {
  return (
    window as Window & {
      BarcodeDetector?: new () => {
        detect: (image: ImageBitmap) => Promise<{ rawValue: string }[]>;
      };
    }
  ).BarcodeDetector;
}
export async function detectCode(file: File) {
  const Detector = detector();
  if (!Detector || file.size > 10000000) return;
  const image = await createImageBitmap(file);
  try {
    const matches = (await new Detector().detect(image)).filter((m) =>
      barcode(m.rawValue),
    );
    if (matches.length === 1) return matches[0].rawValue;
  } finally {
    image.close();
  }
}
