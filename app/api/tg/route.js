import { after } from "next/server";
import { tg, say, tgOn, tgSecret } from "../../../lib/tg.js";
import { kv, kvOn } from "../../../lib/kv.js";
import { receipt } from "../../../lib/receipt.js";
import { digest } from "../../../lib/digest.js";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const MAX_PER_CHAT = 3, MAX_TOTAL = 200;
const HELP = `Swap Receipt bot. Read-only: it never asks for keys or signatures.
/watch &lt;wallet&gt; daily summary of that wallet's swap costs and sandwiches (up to ${MAX_PER_CHAT})
/check &lt;wallet&gt; summary of the last 24 hours now
/list your watched wallets
/unwatch &lt;wallet&gt; stop`;

// GET: bot username for the site's "Watch on Telegram" link; ?setup=1 (re)registers the webhook, which is idempotent.
export async function GET(req) {
  if (!tgOn) return Response.json({ on: false });
  const u = new URL(req.url);
  if (u.searchParams.get("setup")) {
    const r = await tg("setWebhook", { url: `${u.origin}/api/tg`, secret_token: tgSecret(), allowed_updates: ["message"] });
    await tg("setMyCommands", { commands: [["watch", "Daily summary for a wallet"], ["check", "Last 24 hours now"], ["list", "Your watched wallets"], ["unwatch", "Stop watching a wallet"]].map(([command, description]) => ({ command, description })) });
    await tg("setMyName", { name: "Swap Receipt by ZeroBots" });
    await tg("setMyShortDescription", { short_description: "What did your Solana swaps really cost? Price vs market, fees and sandwich alerts. Read-only. receipt.zerobots.network" });
    await tg("setMyDescription", { description: "Swap Receipt checks a Solana wallet's swaps against the market price that minute (CoinGecko 1-minute candles), adds up fees and Jito tips, and flags likely sandwich attacks.\n\n/check <wallet> last 24 hours now\n/watch <wallet> daily summary\n\nRead-only: it never asks for keys, seed phrases or signatures. Information, not financial advice." });
    return Response.json({ ok: !!r?.ok });
  }
  const me = await tg("getMe", {});
  return Response.json({ on: true, username: me?.result?.username || null }, { headers: { "cache-control": "public, s-maxage=86400" } });
}

export async function POST(req) {
  if (!tgOn || req.headers.get("x-telegram-bot-api-secret-token") !== tgSecret()) return new Response("no", { status: 401 });
  const m = (await req.json().catch(() => ({}))).message;
  const chat = m?.chat?.id, text = String(m?.text || "").trim();
  if (!chat || !text) return Response.json({ ok: true });
  const [cmd0, arg = ""] = text.split(/\s+/);
  const cmd = cmd0.split("@")[0].toLowerCase(), w = arg.trim();
  const key = `sr:watch:${chat}`;
  const reply = (t) => after(() => say(chat, t));

  if (cmd === "/start" && ADDR.test(w)) return handle("/watch", w);
  return handle(cmd, w);

  async function handle(c, w) {
    if (c === "/watch" || c === "/check") {
      if (!ADDR.test(w)) { reply(`Send it like: ${c} &lt;Solana wallet address&gt;`); return Response.json({ ok: true }); }
      if (c === "/watch") {
        if (!kvOn) { reply("Watching is not set up yet. Try /check."); return Response.json({ ok: true }); }
        const mine = (await kv("SMEMBERS", key)) || [];
        if (!mine.includes(w)) {
          if (mine.length >= MAX_PER_CHAT) { reply(`You can watch up to ${MAX_PER_CHAT} wallets. /unwatch one first.`); return Response.json({ ok: true }); }
          if (Number(await kv("SCARD", "sr:chats")) >= MAX_TOTAL && !(await kv("SISMEMBER", "sr:chats", chat))) { reply("The watch list is full for now. Try /check."); return Response.json({ ok: true }); }
          await kv("SADD", key, w); await kv("SADD", "sr:chats", chat);
        }
        reply(`Watching ${w.slice(0, 4)}…${w.slice(-4)}. You'll get a summary each day after 01:00 UTC. Here is the last 24 hours:`);
      }
      // The receipt takes 10–40 s, so answer Telegram now and send the result after.
      after(async () => { const r = await receipt(w, { limit: 15, days: 1 }); await say(chat, r.error ? r.error : digest(r, 1)); });
      return Response.json({ ok: true });
    }
    if (c === "/unwatch") { if (kvOn) { await kv("SREM", key, w); if (!Number(await kv("SCARD", key))) await kv("SREM", "sr:chats", chat); } reply("Stopped."); return Response.json({ ok: true }); }
    if (c === "/list") { const mine = kvOn ? (await kv("SMEMBERS", key)) || [] : []; reply(mine.length ? mine.join("\n") : "No wallets yet. /watch &lt;wallet&gt;"); return Response.json({ ok: true }); }
    reply(HELP);
    return Response.json({ ok: true });
  }
}
