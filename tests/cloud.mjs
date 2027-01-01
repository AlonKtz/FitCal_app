import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const [url, key] = readFileSync("src/cloud.ts", "utf8").match(
  /https:\/\/[a-z]+\.supabase\.co|sb_publishable_[\w-]+/g,
);
const client = createClient(url, key);
for (const name of [
  "fitcal_profiles",
  "fitcal_owner",
  "fitcal_days",
  "fitcal_food_preferences",
]) {
  const { error, status } = await client
    .from(name)
    .select("*", { head: true })
    .abortSignal(AbortSignal.timeout(12000));
  console.log(name, status, error?.code);
  assert.ok([401, 403].includes(status));
}
const response = await fetch(url + "/auth/v1/settings", {
  headers: { apikey: key },
  signal: AbortSignal.timeout(12000),
});
assert.equal(response.status, 200);
const settings = await response.json();
assert.equal(settings.disable_signup, false, "Signups disabled");
const health = await client.rpc("fitcal_health");
assert.ok([401, 403].includes(health.status));
const member = await client.rpc("fitcal_member");
assert.ok([401, 403].includes(member.status));
console.log("Signup enabled. Anonymous membership denied.");
assert.equal(settings.external.google, true, "Google OAuth disabled");
console.log("Google OAuth enabled");
