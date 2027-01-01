import EmbeddedPostgres from "embedded-postgres";
import { Pool } from "pg";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

// Never accept an external database connection or credentials.
const host = "127.0.0.1",
  port = 52000 + Math.floor(Math.random() * 9000),
  password = randomUUID();
const db = new EmbeddedPostgres({
  databaseDir: mkdtempSync(join(tmpdir(), "fitcal-test-")),
  port,
  password,
  persistent: false,
  authMethod: "scram-sha-256",
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
  postgresFlags: ["-h", host],
  onLog: () => {},
});
const pool = new Pool({
  host,
  port,
  password,
  user: "postgres",
  database: "postgres",
  max: 24,
  connectionTimeoutMillis: 5000,
  statement_timeout: 8000,
});
// Wait for the final socket closures before terminating the temporary server.
const closed = [];
pool.on("connect", (client) =>
  closed.push(new Promise((resolve) => client.once("end", resolve))),
);
const actors = Array.from({ length: 24 }, () => ({
  id: randomUUID(),
  sid: randomUUID(),
}));
async function as(a, sql, args = []) {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query("set local role authenticated");
    await c.query("select set_config('request.jwt.claims',$1,true)", [
      JSON.stringify({ sub: a.id, session_id: a.sid }),
    ]);
    const r = await c.query(sql, args);
    await c.query("commit");
    return r;
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    c.release();
  }
}
const remove = (a, id = a.id, word = "DELETE") =>
  as(a, "select public.delete_fitcal_account($1,$2)", [id, word]);
try {
  await db.initialise();
  await db.start();
  await pool.query(`create role anon;create role authenticated;
 create schema auth;grant usage on schema auth to authenticated;
 create table auth.users(id uuid primary key);
 create table auth.identities(user_id uuid references auth.users on delete cascade,provider text,identity_data jsonb);
 create table auth.sessions(id uuid primary key,user_id uuid references auth.users on delete cascade,created_at timestamptz default now(),not_after timestamptz);
 create function auth.jwt() returns jsonb language sql stable as $$select current_setting('request.jwt.claims',true)::jsonb$$;
 create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;`);
  const dir = new URL("../../supabase/migrations/", import.meta.url);
  for (const name of readdirSync(dir).sort())
    await pool.query(readFileSync(new URL(name, dir), "utf8"));
  const owner = actors[0];
  await pool.query("insert into fitcal_private.allowed_google values ($1)", [
    owner.id + "@gmail.com",
  ]);
  for (const a of actors) {
    await pool.query("insert into auth.users values ($1)", [a.id]);
    await pool.query("insert into auth.sessions(id,user_id) values ($1,$2)", [
      a.sid,
      a.id,
    ]);
    await pool.query("insert into auth.identities values ($1,'google',$2)", [
      a.id,
      { email: a.id + "@gmail.com", email_verified: true },
    ]);
  }
  assert.equal(
    (
      await pool.query(
        "select has_function_privilege('anon','public.delete_fitcal_account(uuid,text)','EXECUTE') as allowed",
      )
    ).rows[0].allowed,
    false,
  );
  const date = "2026-12-31";
  const payload = (a) => ({
    date,
    goal: 2000,
    mode: 1,
    steps: 0,
    active: 0,
    targets: [100, 250, 60],
    meals: Array.from({ length: 30 }, (_, i) => ({
      id: String(i),
      name: "אורז מבושל",
      grams: 100,
      kcal: 130,
      p: 2,
      c: 28,
      f: 1,
    })),
    foodChoice: { lookup: "rice", product: a.id },
  });
  await as(
    actors[1],
    "insert into public.fitcal_profiles(age,height,sex,level) values(30,180,0,1)",
  );
  assert.equal(
    (await as(owner, "select * from public.fitcal_profiles")).rowCount,
    0,
  );
  assert.equal(
    (await as(actors[1], "select age from public.fitcal_profiles")).rows[0].age,
    30,
  );
  await assert.rejects(
    as(actors[1], "update public.fitcal_profiles set age=0"),
  );
  await pool.query("delete from fitcal_private.budgets");
  await Promise.all(
    actors.map((a) =>
      as(a, "insert into public.fitcal_days(day,data) values ($1,$2)", [
        date,
        payload(a),
      ]),
    ),
  );
  if (process.argv.includes("--cloud")) {
    for (const [i, a] of actors.slice(0, 4).entries()) {
      const day = "2024-01-01";
      await as(a, "insert into public.fitcal_days(day,data) values ($1,$2)", [
        day,
        { ...payload(a), date: day, weight: 75 + i },
      ]);
    }
    await (await import("./cloud.mjs")).cloudRun(actors, port, password);
    await pool.query("delete from public.fitcal_days where day<>$1", [date]);
    await pool.query(
      "update fitcal_private.budgets set started=now()-interval '61 seconds'",
    );
    await Promise.all(
      actors.map((a) => as(a, "update public.fitcal_days set revision=1")),
    );
    await pool.query(
      "update fitcal_private.budgets set started=now()-interval '61 seconds'",
    );
  }
  const run = async (label, count, job) => {
    const t = performance.now(),
      durations = [];
    await Promise.all(
      actors.map(async (a, j) => {
        for (let i = 0; i < count; i++) {
          const start = performance.now();
          await job(a, j, i);
          durations.push(performance.now() - start);
          if (label === "sustained")
            await new Promise((resolve) => setTimeout(resolve, 100));
        }
      }),
    );
    durations.sort((a, b) => a - b);
    console.log(
      label,
      JSON.stringify({
        clients: actors.length,
        operations: durations.length,
        opsPerSecond: Math.round(
          (durations.length * 1000) / (performance.now() - t),
        ),
        p95ms: +durations[Math.ceil(0.95 * durations.length) - 1].toFixed(2),
      }),
    );
  };
  await run("mixed", 500, async (a, j, i) => {
    if (i % 25 === 0) {
      const r = await as(
        a,
        "update public.fitcal_days set data=$1,revision=revision+1 where day=$2 and revision=$3 returning revision",
        [payload(a), date, i / 25 + 1],
      );
      assert.equal(r.rowCount, 1);
    } else {
      const r = await as(
        a,
        "select d.user_id,d.data,p.product from public.fitcal_days d join public.fitcal_food_preferences p using(user_id) where d.day=$1",
        [date],
      );
      assert.equal(r.rowCount, 1);
      assert.equal(r.rows[0].user_id, a.id);
      assert.equal(r.rows[0].product, a.id);
    }
  });
  const expire = () =>
    pool.query(
      "update fitcal_private.budgets set started=now()-interval '61 seconds'",
    );
  await expire();
  const burst = await Promise.allSettled(
    Array.from({ length: 48 }, () =>
      as(actors[1], "update public.fitcal_days set data=data where day=$1", [
        date,
      ]),
    ),
  );
  assert.equal(burst.filter((r) => r.status === "fulfilled").length, 30);
  assert.equal(
    burst.filter((r) => r.status === "rejected" && r.reason.code === "PT429")
      .length,
    18,
  );
  await assert.rejects(
    as(actors[1], "update public.fitcal_food_preferences set product=product"),
    { code: "PT429" },
  );
  await Promise.all(
    Array.from({ length: 10 }, () =>
      as(actors[1], "select public.fitcal_report('load')"),
    ),
  );
  assert.equal(
    (await as(owner, "select * from public.fitcal_health()")).rows[0].hits,
    "6",
  );
  assert.equal(
    (await as(actors[1], "select * from public.fitcal_health()")).rowCount,
    0,
  );
  await as(actors[1], "select public.fitcal_report('unknown')");
  const racers = await Promise.all(
    actors.map(() =>
      as(owner, "update public.fitcal_days set revision=22 where revision=21"),
    ),
  );
  assert.equal(
    racers.reduce((s, r) => s + r.rowCount, 0),
    1,
  );
  await expire();
  if (process.argv.includes("--soak")) {
    await run("sustained", 600, async (a, j, i) => {
      const r =
        i % 25 === 0
          ? await as(
              a,
              "update public.fitcal_days set data=$1,revision=revision+1 where day=$2 returning user_id",
              [payload(a), date],
            )
          : await as(
              a,
              "select user_id,data from public.fitcal_days where day=$1",
              [date],
            );
      assert.equal(r.rowCount, 1);
      assert.equal(r.rows[0].user_id, a.id);
    });
  }
  const quota = await Promise.all(
    actors.map((a) =>
      as(a, "select public.reserve_fitcal_call($1) as ok", [randomUUID()]),
    ),
  );
  assert.equal(quota.filter((r) => r.rows[0].ok).length, 3);
  await assert.rejects(remove(owner, actors[1].id), { code: "42501" });
  await assert.rejects(remove(owner, owner.id, "no"), { code: "42501" });
  await assert.rejects(
    remove({ ...owner, sid: actors[1].sid }),
    /recent_login_required/,
  );
  await pool.query(
    "update auth.sessions set created_at=now()-interval '11 min' where user_id=$1",
    [owner.id],
  );
  await assert.rejects(remove(owner), /recent_login_required/);
  await pool.query("update auth.sessions set created_at=now()");
  await pool.query(
    "create table blocker(id uuid references auth.users);insert into blocker select user_id from public.fitcal_owner",
  );
  await assert.rejects(remove(owner), { code: "23503" });
  assert.equal(
    (await as(owner, "select * from public.fitcal_days")).rowCount,
    1,
  );
  await pool.query("delete from blocker");
  const both = await Promise.allSettled([remove(owner), remove(owner)]);
  assert.equal(both.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(
    (await as(owner, "select * from public.fitcal_days")).rowCount,
    0,
  );
  assert.equal(
    (await as(actors[1], "select * from public.fitcal_days")).rowCount,
    1,
  );
  await Promise.all(actors.slice(1).map((a) => remove(a)));
  for (const table of [
    "auth.users",
    "auth.identities",
    "auth.sessions",
    "public.fitcal_profiles",
    "public.fitcal_days",
    "public.fitcal_food_preferences",
    "public.fitcal_owner",
    "fitcal_private.allowed_google",
  ])
    assert.equal((await pool.query("select * from " + table)).rowCount, 0);
  assert.equal(
    (
      await pool.query(
        "select * from fitcal_private.ai_calls where user_id is not null",
      )
    ).rowCount,
    0,
  );
  console.log(
    "PASS: isolation, revision race, AI quota, owner and member deletion, rollback, stale sessions and duplicate submissions",
  );
} finally {
  await pool.end();
  await Promise.all(closed);
  await db.stop();
}
