// Upstash Redis over REST (env added by the Vercel integration). No SDK needed: one POST per command.
const URL_ = process.env.KV_REST_API_URL, TOKEN = process.env.KV_REST_API_TOKEN;
export const kvOn = !!(URL_ && TOKEN);
export async function kv(...cmd) {
  if (!kvOn) return null;
  const r = await fetch(URL_, { method: "POST", headers: { authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(cmd.map(String)), cache: "no-store" });
  const j = await r.json().catch(() => ({}));
  if (j.error) throw new Error("kv: " + j.error);
  return j.result;
}

/** Count each newly seen sandwich once, by the victim's tx, for the public "top bots" board. Stores bot wallets only. */
export async function recordSandwiches(rows) {
  if (!kvOn) return;
  for (const r of rows) {
    if (!r.sand?.likely || !r.sand.attacker) continue;
    if (!(await kv("SADD", "sr:seen", r.sig))) continue;
    await kv("ZINCRBY", "sr:bots", 1, r.sand.attacker);
    if (Number.isFinite(r.exec?.lossUsd)) await kv("HINCRBYFLOAT", "sr:botloss", r.sand.attacker, r.exec.lossUsd.toFixed(4));
  }
}

export async function topBots(n = 10) {
  if (!kvOn) return null;
  const z = (await kv("ZREVRANGE", "sr:bots", 0, n - 1, "WITHSCORES")) || [];
  const out = [];
  for (let i = 0; i < z.length; i += 2) out.push({ wallet: z[i], count: Number(z[i + 1]), victimCostUsd: Number((await kv("HGET", "sr:botloss", z[i])) || 0) });
  return out;
}
