export const categories = [
  "load",
  "save",
  "conflict",
  "quota",
  "ai",
  "catalog",
  "runtime",
  "backup",
] as const;
const sent = new Map<string, number>();
export function record(category: (typeof categories)[number]) {
  if (
    location.search === "?demo" ||
    location.hostname === "127.0.0.1" ||
    Date.now() - (sent.get(category) ?? 0) < 15000
  )
    return;
  sent.set(category, Date.now());
  void import("./cloud.ts")
    .then(({ client }) => client.rpc("fitcal_report", { category }))
    .catch(() => {});
}
