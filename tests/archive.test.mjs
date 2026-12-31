import test from "node:test";
import assert from "node:assert/strict";
import { exportArchive, importArchive, parseArchive } from "../src/archive.ts";
import { empty } from "../src/store.ts";
const day = empty("2026-12-31"),
  account = "member";
const file = {
  version: 2,
  account,
  days: [day],
  preferences: [{ lookup: "אורז", product: "אורז לבן" }],
};
test("reject wrong account, duplicate dates and injected preference commands before writes", () => {
  for (const patch of [
    { account: "different" },
    { days: [day, day] },
    { days: [{ ...day, foodChoices: [] }] },
    { preferences: [{ lookup: "", product: "x" }] },
  ]) {
    assert.throws(() =>
      parseArchive(JSON.stringify({ ...file, ...patch }), account),
    );
  }
});
test("cloud journal round trip skips existing records, cancel and retry safely", async (t) => {
  const days = new Map([[day.date, day]]),
    prefs = new Map([["אורז", "אורז לבן"]]);
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const u = new URL(url);
    if (u.pathname.endsWith("fitcal_member")) return Response.json(account);
    const journal = u.pathname.endsWith("fitcal_days");
    if (init.method === "GET") {
      assert.equal(u.searchParams.get("user_id"), "eq." + account);
      return Response.json(
        journal
          ? u.searchParams.has("day")
            ? []
            : [...days].map(([day, data]) => ({ day, data }))
          : Number(u.searchParams.get("offset"))
            ? []
            : [...prefs].map(([lookup, product]) => ({ lookup, product })),
      );
    }
    assert.match(
      new Headers(init.headers).get("prefer"),
      /resolution=ignore-duplicates/,
    );
    for (const r of JSON.parse(init.body)) {
      if (journal) {
        if (!days.has(r.day)) days.set(r.day, r.data);
      } else if (!prefs.has(r.lookup)) prefs.set(r.lookup, r.product);
    }
    return new Response(null, { status: 201 });
  });
  const raw = await exportArchive();
  assert.deepEqual(JSON.parse(raw), file);
  days.clear();
  prefs.clear();
  assert.equal(await importArchive(raw, () => false), false);
  assert.equal(days.size, 0);
  await importArchive(raw, () => true);
  assert.deepEqual(days.get(day.date), day);
  assert.equal(prefs.get("אורז"), "אורז לבן");
  days.get(day.date).steps = 5432;
  prefs.set("אורז", "אורז מלא");
  await importArchive(raw, () => true);
  assert.equal(days.get(day.date).steps, 5432);
  assert.equal(prefs.get("אורז"), "אורז מלא");
});
