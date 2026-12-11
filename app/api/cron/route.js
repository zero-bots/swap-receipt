import { kv, kvOn } from "../../../lib/kv.js";
import { say, tgOn } from "../../../lib/tg.js";
import { receipt } from "../../../lib/receipt.js";
import { digest, short, SITE } from "../../../lib/digest.js";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

async function jobs() {
  const chats = (await kv("SMEMBERS", "sr:chats")) || [], out = [];
  for (const c of chats) for (const w of (await kv("SMEMBERS", `sr:watch:${c}`)) || []) out.push([c, w]);
  return out;
}
async function each(list, fn) { for (let i = 0; i < list.length; i += 4) await Promise.all(list.slice(i, i + 4).map(fn)); }

// Daily digest (Vercel cron, 01:00 UTC) or ?job=sandwich (hourly, from a GitHub Actions schedule): alert once per sandwiched swap.
// Locks make extra calls do nothing, so the public URL cannot run up costs.
export async function GET(req) {
  if (!kvOn || !tgOn) return Response.json({ skipped: "not set up" });
  const hourly = new URL(req.url).searchParams.get("job") === "sandwich";
  if (!(await kv("SET", hourly ? "sr:sandlock" : "sr:cronlock", Date.now(), "NX", "EX", hourly ? 3000 : 72000))) return Response.json({ skipped: "already ran" });
  const list = await jobs(), cache = new Map(); let sent = 0;
  const get = (w) => { if (!cache.has(w)) cache.set(w, receipt(w, { limit: hourly ? 10 : 15, days: 1 })); return cache.get(w); };
  await each(list, async ([c, w]) => {
    const r = await get(w);
    if (r.error) return;
    if (!hourly) {
      const prev = await kv("GET", `sr:prev:${w}`);
      const d = digest(r, 1, { prev: prev == null ? null : Number(prev), daily: true });
      await say(c, d.text, d.buttons); sent++;
      if (r.summary?.priced) await kv("SET", `sr:prev:${w}`, r.summary.total.toFixed(4), "EX", 172800);
      return;
    }
    for (const x of r.rows.filter((x) => x.sand?.likely)) {
      if (!(await kv("SET", `sr:alert:${c}:${x.sig}`, 1, "NX", "EX", 604800))) continue;
      const loss = Number.isFinite(x.exec?.lossUsd) ? ` It cost about <code>$${x.exec.lossUsd.toFixed(2)}</code> against the market price that minute.` : "";
      await say(c, `🥪 <b>Sandwich alert</b> · <code>${short(w)}</code>\n\nA swap in the last 24h looks sandwiched: bot <code>${short(x.sand.attacker)}</code> traded just before and after it in the same pool.${loss}`,
        [[{ text: "📄 See this swap", url: `${SITE}/?tx=${x.sig}` }, { text: "🔎 Solscan", url: `https://solscan.io/tx/${x.sig}` }]]);
      sent++;
      const hook = await kv("GET", `sr:hook:${c}`);
      // redirect: "manual" so a public URL cannot bounce the request to an internal host.
      if (hook) await fetch(hook, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(4000), headers: { "content-type": "application/json", "user-agent": "SwapReceipt/1.0" },
        body: JSON.stringify({ event: "sandwich", wallet: w, tx: x.sig, time: x.time, bot: x.sand.attacker, lossUsd: Number.isFinite(x.exec?.lossUsd) ? x.exec.lossUsd : null, receipt: `${SITE}/?tx=${x.sig}` }) }).catch(() => {});
    }
  });
  return Response.json({ job: hourly ? "sandwich" : "daily", wallets: cache.size, sent });
}
