import Dexie from "dexie";
import { type Day, empty, validate } from "./store.ts";
export const db = new Dexie("fitcal-v1");
db.version(1).stores({ days: "date" });
export const days = db.table<Day, string>("days");

export async function read(date: string) {
  const current = await days.get(date);
  if (current) return validate(current);
  const last = await days.where("date").below(date).last();
  return last
    ? {
        ...empty(date),
        goal: last.goal,
        targets: last.targets,
        mode: last.mode,
      }
    : empty(date);
}
const writes: number[] = [];
export function update(date: string, change: (d: Day) => void) {
  const now = Date.now();
  while (writes.length && writes[0] < now - 60000) writes.shift();
  if (writes.length >= 30) throw Error("limit");
  writes.push(now);
  return db.transaction("rw", days, async () => {
    const d = await read(date);
    change(d);
    await days.put(validate(d));
    return d;
  });
}

export function backup() {
  return days.toArray().then((data) => JSON.stringify({ version: 1, data }));
}
export async function restore(raw: string) {
  if (new Blob([raw]).size > 2_000_000) throw Error("size");
  const { version, data } = JSON.parse(raw);
  if (version !== 1 || !Array.isArray(data) || !data.length)
    throw Error("invalid");
  const rows = data.map(validate);
  await db.transaction("rw", days, () => days.bulkAdd(rows));
}
