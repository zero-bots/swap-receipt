import { kv, kvOn } from "../../../lib/kv.js";
import { say, tgOn } from "../../../lib/tg.js";
import { receipt } from "../../../lib/receipt.js";
import { digest } from "../../../lib/digest.js";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Daily digest (Vercel cron, 01:00 UTC). A lock makes extra calls do nothing, so the public URL cannot run up costs.
export async function GET() {
  if (!kvOn || !tgOn) return Response.json({ skipped: "not set up" });
  if (!(await kv("SET", "sr:cronlock", Date.now(), "NX", "EX", 72000))) return Response.json({ skipped: "already ran" });
  const chats = (await kv("SMEMBERS", "sr:chats")) || [];
  const jobs = [];
  for (const c of chats) for (const w of (await kv("SMEMBERS", `sr:watch:${c}`)) || []) jobs.push([c, w]);
  const cache = new Map(); let sent = 0;
  for (let i = 0; i < jobs.length; i += 4) {
    await Promise.all(jobs.slice(i, i + 4).map(async ([c, w]) => {
      if (!cache.has(w)) cache.set(w, receipt(w, { limit: 15, days: 1 }));
      const r = await cache.get(w);
      if (!r.error) { await say(c, digest(r, 1)); sent++; }
    }));
  }
  return Response.json({ wallets: cache.size, sent });
}
