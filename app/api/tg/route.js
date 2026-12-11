import { hookUrl } from "../../../lib/hook.js";
import { after } from "next/server";
import { tg, say, tgOn, tgSecret } from "../../../lib/tg.js";
import { kv, kvOn } from "../../../lib/kv.js";
import { receipt } from "../../../lib/receipt.js";
import { digest, HELP, helpButtons, short, SAMPLE } from "../../../lib/digest.js";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const MAX_PER_CHAT = 3, MAX_TOTAL = 200;
const COMMANDS = [["check", "Last 24h receipt for a wallet"], ["watch", "Daily report for a wallet"], ["list", "Your watched wallets"], ["unwatch", "Stop a daily report"], ["webhook", "Also POST sandwich alerts to your URL"], ["help", "How to use the bot"]];

// GET: bot username for the site's link; ?setup=1 (re)registers webhook, commands and profile texts (idempotent).
export async function GET(req) {
  if (!tgOn) return Response.json({ on: false });
  const u = new URL(req.url);
  if (u.searchParams.get("setup")) {
    const r = await tg("setWebhook", { url: `${u.origin}/api/tg`, secret_token: tgSecret(), allowed_updates: ["message", "callback_query"] });
    await tg("setMyCommands", { commands: COMMANDS.map(([command, description]) => ({ command, description })) });
    await tg("setMyName", { name: "Swap Receipt by ZeroBots" });
    await tg("setMyShortDescription", { short_description: "What did your Solana swaps really cost? Price vs market, fees and sandwich alerts. Read-only. receipt.zerobots.network" });
    await tg("setMyDescription", { description: "Swap Receipt checks a Solana wallet's swaps against the market price that minute (CoinGecko 1-minute candles), adds up fees and Jito tips, and flags likely sandwich attacks.\n\n/check <wallet> last 24h now\n/watch <wallet> daily report\n\nRead-only: it never asks for keys, seed phrases or signatures. Information, not financial advice." });
    return Response.json({ ok: !!r?.ok });
  }
  const me = await tg("getMe", {});
  return Response.json({ on: true, username: me?.result?.username || null }, { headers: { "cache-control": "public, s-maxage=86400" } });
}

const ok = () => Response.json({ ok: true });

export async function POST(req) {
  if (!tgOn || req.headers.get("x-telegram-bot-api-secret-token") !== tgSecret()) return new Response("no", { status: 401 });
  const u = await req.json().catch(() => ({}));
  if (u.callback_query) {
    const q = u.callback_query, chat = q.message?.chat?.id, [act, w] = String(q.data || "").split(":");
    after(() => tg("answerCallbackQuery", { callback_query_id: q.id }));
    if (chat && ADDR.test(w || "")) await run(chat, "/" + act, w);
    return ok();
  }
  const m = u.message, chat = m?.chat?.id, text = String(m?.text || "").trim();
  if (!chat || !text) return ok();
  const [c0, arg = ""] = text.split(/\s+/);
  let cmd = c0.split("@")[0].toLowerCase(), w = arg.trim();
  if (ADDR.test(c0)) { cmd = "/check"; w = c0; } // a bare address means "check this"
  if (cmd === "/start" && ADDR.test(w)) cmd = "/watch";
  await run(chat, cmd, w);
  return ok();
}

async function run(chat, cmd, w) {
  const key = `sr:watch:${chat}`;
  const send = (t, b) => after(() => say(chat, t, b));
  const bad = (c) => send(`🤔 That doesn't look like a Solana wallet address.\n\nSend it like:\n${c} <code>${SAMPLE}</code>`);
  if (cmd === "/check" || cmd === "/watch") {
    if (!ADDR.test(w)) return bad(cmd);
    if (cmd === "/watch") {
      if (!kvOn) return send("Daily reports are not available right now. Try /check.");
      const mine = (await kv("SMEMBERS", key)) || [];
      if (!mine.includes(w)) {
        if (mine.length >= MAX_PER_CHAT) return send(`You already watch ${MAX_PER_CHAT} wallets. Remove one with /list first.`);
        if (Number(await kv("SCARD", "sr:chats")) >= MAX_TOTAL && !(await kv("SISMEMBER", "sr:chats", chat))) return send("The watch list is full right now. You can still use /check.");
        await kv("SADD", key, w); await kv("SADD", "sr:chats", chat);
      }
      await say(chat, `🔔 Watching <code>${short(w)}</code>.\nA report arrives every day around 01:00 UTC (08:00 in Vietnam).\n\nHere are the last 24 hours:`);
    }
    // A receipt takes 10–40 s: answer Telegram now, send the result after.
    after(async () => {
      await tg("sendChatAction", { chat_id: chat, action: "typing" });
      const r = await receipt(w, { limit: 15, days: 1 });
      if (r.error) return say(chat, `⚠️ ${r.error} Try again in a minute.`);
      const d = digest(r, 1);
      await say(chat, d.text, d.buttons);
    });
    return;
  }
  if (cmd === "/webhook") {
    if (!kvOn) return send("Webhooks are not available right now.");
    if (/^(off|stop|none)$/i.test(w)) { await kv("DEL", `sr:hook:${chat}`); return send("🔕 Webhook removed."); }
    const u = hookUrl(w);
    if (!u) return send("Send a public https URL, like:\n/webhook <code>https://example.com/hook</code>\n\n/webhook off to remove it.");
    await kv("SET", `sr:hook:${chat}`, u);
    return send(`🔗 Sandwich alerts for your watched wallets will also be POSTed as JSON to\n<code>${u}</code>\n\n/webhook off to stop.`);
  }
  if (cmd === "/unwatch") {
    if (!ADDR.test(w)) return bad(cmd);
    if (kvOn) { await kv("SREM", key, w); await kv("HDEL", "sr:last", `${chat}:${w}`); if (!Number(await kv("SCARD", key))) await kv("SREM", "sr:chats", chat); }
    return send(`🔕 Stopped the daily report for <code>${short(w)}</code>.`);
  }
  if (cmd === "/list") {
    const mine = kvOn ? (await kv("SMEMBERS", key)) || [] : [];
    if (!mine.length) return send("You are not watching any wallet yet.\n\n/watch <code>wallet</code> to get a daily report.");
    return send(["🔔 <b>Your watched wallets</b>", "", ...mine.map((x, i) => `${i + 1}. <code>${x}</code>`)].join("\n"),
      mine.map((x) => [{ text: `📄 ${short(x)}`, callback_data: "check:" + x }, { text: "🔕 Unwatch", callback_data: "unwatch:" + x }]));
  }
  return send(HELP, helpButtons);
}
