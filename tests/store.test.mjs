import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import { db, days, read, update, backup, restore } from "../src/localStore.ts";
import { add, total } from "../src/store.ts";
test("concurrent writes and retries", async () => {
  const date = "2026-12-30";
  await Promise.all(
    Array.from({ length: 20 }, (_, i) =>
      update(date, (d) =>
        add(d, {
          id: String(i % 10),
          name: "food",
          grams: 125,
          kcal: 200,
          p: 25,
          c: 0,
          f: 0,
        }),
      ),
    ),
  );
  assert.equal(total(await read(date), "kcal"), 2000);
});
test("restore, conflict rollback and size cap", async () => {
  const data = await backup();
  await days.clear();
  await restore(data);
  assert.equal(await backup(), data);
  await assert.rejects(restore(data));
  const mixed = JSON.parse(data);
  mixed.data.unshift({ ...mixed.data[0], date: "2026-12-29" });
  await assert.rejects(restore(JSON.stringify(mixed)));
  await assert.rejects(restore(" ".repeat(2000001)));
  assert.equal(await backup(), data);
  db.close();
});
