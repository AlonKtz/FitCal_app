import { createClient } from "@supabase/supabase-js";
import { empty, validate, type Day } from "./store.ts";
export const client = createClient(
  "https://kfflouredsitzmnycjdd.supabase.co",
  "sb_publishable_024gALxYkh7kUxvN16boQw_HTRgQX9V",
  {
    auth: { flowType: "pkce" },
    global: {
      fetch: (url, init) =>
        fetch(url, {
          ...init,
          signal: AbortSignal.any([
            AbortSignal.timeout(12000),
            ...(init?.signal ? [init.signal] : []),
          ]),
        }),
    },
  },
);
export async function owner() {
  const result = await client.rpc("fitcal_member").throwOnError();
  if (typeof result.data === "string" && typeof localStorage !== "undefined") {
    try {
      const product = localStorage.getItem("fitcal.pro");
      if (
        product &&
        (await client.from("fitcal_owner").select("user_id").maybeSingle()).data
          ?.user_id === result.data
      ) {
        await client
          .from("fitcal_food_preferences")
          .upsert(
            { user_id: result.data, lookup: "יוגורט פרו", product },
            { ignoreDuplicates: true },
          )
          .throwOnError();
        localStorage.removeItem("fitcal.pro");
      }
    } catch {
      /* Retry the legacy import on next sign-in. */
    }
  }
  return typeof result.data === "string" && !!result.data;
}
export async function preferences(keys: string[], signal?: AbortSignal) {
  const query = client
    .from("fitcal_food_preferences")
    .select("lookup,product")
    .in("lookup", [...new Set(keys)]);
  if (signal) query.abortSignal(signal);
  const { data } = await query.throwOnError();
  return new Map<string, string>(data.map((r) => [r.lookup, r.product]));
}
export async function preferredFood(
  lookup: string,
): Promise<string | undefined> {
  const { data } = await client
    .from("fitcal_food_preferences")
    .select("product")
    .eq("lookup", lookup)
    .maybeSingle()
    .throwOnError();
  return data?.product;
}
export async function history(date: string): Promise<Day[]> {
  const since = new Date(date);
  since.setUTCDate(since.getUTCDate() - 29);
  const { data } = await client
    .from("fitcal_days")
    .select("day,data")
    .gte("day", since.toISOString().slice(0, 10))
    .lt("day", date)
    .order("day", { ascending: false })
    .limit(29)
    .throwOnError();
  return data.map((r) => {
    if (r.day !== r.data.date || r.day >= date) throw Error("invalid");
    return validate(r.data);
  });
}
const versions = new WeakMap<Day, number>();
export async function loadDay(date: string) {
  const { data } = await client
    .from("fitcal_days")
    .select("day,data,revision")
    .lte("day", date)
    .order("day", { ascending: false })
    .limit(1)
    .maybeSingle()
    .throwOnError();
  if (!data) return empty(date);
  const row = validate(data.data);
  if (
    row.date !== data.day ||
    data.day > date ||
    !Number.isSafeInteger(data.revision) ||
    data.revision < 1
  )
    throw Error("invalid");
  if (data.day !== date)
    return {
      ...empty(date),
      goal: row.goal,
      mode: row.mode,
      targets: row.targets,
    };
  versions.set(row, data.revision);
  return row;
}
export async function writeDay(current: Day, change: (d: Day) => void) {
  const version = versions.get(current);
  const data = structuredClone(current);
  change(data);
  if (data.date !== current.date) throw Error("invalid");
  validate(data);
  const table = client.from("fitcal_days");
  const query = version
    ? table
        .update({ data, revision: version + 1 })
        .eq("day", current.date)
        .eq("revision", version)
    : table.insert({ day: current.date, data });
  const result = await query.select("revision").maybeSingle();
  if (result.error?.code === "23505" || (!result.error && !result.data))
    throw Error("conflict");
  if (result.error?.code === "PT429") throw Error("limit");
  if (result.error) throw result.error;
  delete data.foodChoice;
  delete data.foodChoices;
  versions.set(data, result.data!.revision);
  return data;
}

export type Profile = {
  age: number;
  height: number;
  sex: number;
  level: number;
};
export async function profileOnly() {
  const p = await client
    .from("fitcal_profiles")
    .select("age,height,sex,level")
    .maybeSingle()
    .throwOnError();
  return p.data as Profile | null;
}
export async function readProfile(today: string) {
  const [profile, w] = await Promise.all([
    profileOnly(),
    client
      .from("fitcal_days")
      .select("day,kg:data->weight")
      .lte("day", today)
      .not("data->>weight", "is", null)
      .order("day", { ascending: false })
      .limit(1)
      .maybeSingle()
      .throwOnError(),
  ]);
  return {
    profile,
    weight: w.data as { day: string; kg: number } | null,
  };
}
export async function saveProfile(profile: Profile) {
  const { data } = await client.rpc("fitcal_member").throwOnError();
  if (!data) throw Error();
  await client
    .from("fitcal_profiles")
    .upsert({ ...profile, user_id: data })
    .select("user_id")
    .single()
    .throwOnError();
}

export async function previousWeights(date: string) {
  const { data } = await client
    .from("fitcal_days")
    .select("date:day,weight:data->weight")
    .lt("day", date)
    .not("data->>weight", "is", null)
    .order("day", { ascending: false })
    .limit(13)
    .throwOnError();
  return data.filter((r) => Number.isFinite(r.weight) && r.date < date) as {
    date: string;
    weight: number;
  }[];
}
