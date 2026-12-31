import { client } from "./cloud.ts";
import { validate, type Day } from "./store.ts";
type Archive = {
  version: 2;
  account: string;
  days: Day[];
  preferences: { lookup: string; product: string }[];
};
export const archiveLimit = 10 * 1024 * 1024;
async function account() {
  const { data } = await client.rpc("fitcal_member").throwOnError();
  if (!data || typeof data !== "string") throw Error("account");
  return data;
}
export function parseArchive(raw: string, member: string): Archive {
  if (!member || new Blob([raw]).size > archiveLimit) throw Error("size");
  const a: Archive = JSON.parse(raw);
  if (
    a.version !== 2 ||
    a.account !== member ||
    !Array.isArray(a.days) ||
    !Array.isArray(a.preferences)
  )
    throw Error("invalid");
  const dates = new Set(),
    keys = new Set();
  for (const d of a.days) {
    validate(d);
    if (
      dates.has(d.date) ||
      "foodChoice" in d ||
      "foodChoices" in d ||
      new Blob([JSON.stringify(d)]).size > 250000
    )
      throw Error("day");
    dates.add(d.date);
  }
  for (const p of a.preferences) {
    if (
      keys.has(p.lookup) ||
      ![p.lookup, p.product].every(
        (v) => typeof v === "string" && v.trim() && v.length <= 256,
      )
    )
      throw Error("preference");
    keys.add(p.lookup);
  }
  return a;
}
export async function exportArchive() {
  const member = await account();
  const a: Archive = { version: 2, account: member, days: [], preferences: [] };
  let cursor = "",
    bytes = 0;
  for (;;) {
    let query = client
      .from("fitcal_days")
      .select("day,data")
      .eq("user_id", member)
      .order("day")
      .limit(50);
    if (cursor) query = query.gt("day", cursor);
    const { data } = await query.throwOnError();
    if (!data.length) break;
    for (const row of data) {
      if (row.day !== row.data.date || row.day <= cursor) throw Error("day");
      a.days.push(row.data);
      cursor = row.day;
    }
    bytes += new Blob([JSON.stringify(data)]).size;
    if (bytes > archiveLimit) throw Error("size");
  }
  for (let offset = 0; ;) {
    const { data } = await client
      .from("fitcal_food_preferences")
      .select("lookup,product")
      .eq("user_id", member)
      .order("lookup")
      .range(offset, offset + 249)
      .throwOnError();
    if (!data.length) break;
    a.preferences.push(...data);
    offset += data.length;
    bytes += new Blob([JSON.stringify(data)]).size;
    if (bytes > archiveLimit) throw Error("size");
  }
  const raw = JSON.stringify(a);
  parseArchive(raw, await account());
  return raw;
}
export async function importArchive(
  raw: string,
  approve: (days: number, prefs: number) => boolean,
) {
  const a = parseArchive(raw, await account());
  if (!approve(a.days.length, a.preferences.length)) return false;
  // PostgREST ignore-duplicates uses INSERT ... ON CONFLICT DO NOTHING.
  // Each batch can safely be retried after a lost connection.
  for (let i = 0; i < a.days.length; i += 20) {
    if ((await account()) !== a.account) throw Error("account");
    await client
      .from("fitcal_days")
      .upsert(
        a.days.slice(i, i + 20).map((data) => ({ day: data.date, data })),
        { ignoreDuplicates: true },
      )
      .throwOnError();
  }
  for (let i = 0; i < a.preferences.length; i += 100) {
    if ((await account()) !== a.account) throw Error("account");
    await client
      .from("fitcal_food_preferences")
      .upsert(
        a.preferences
          .slice(i, i + 100)
          .map(({ lookup, product }) => ({
            user_id: a.account,
            lookup,
            product,
          })),
        { ignoreDuplicates: true },
      )
      .throwOnError();
  }
  return true;
}
