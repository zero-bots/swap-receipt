import { pretrade } from "../../../lib/pretrade.js";
import { limiter, ipOf } from "../../../lib/limit.js";

export const maxDuration = 30;
const allow = limiter({ perHour: 30, perDay: 120, daily: 3000 });
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export async function GET(req) {
  const u = new URL(req.url).searchParams;
  const mint = u.get("token")?.trim() || "", usd = Number(u.get("usd")), side = u.get("side") === "sell" ? "sell" : "buy";
  if (!ADDR.test(mint)) return Response.json({ error: "That is not a Solana token address." }, { status: 400 });
  if (!(usd >= 1 && usd <= 10_000_000)) return Response.json({ error: "Enter an amount between $1 and $10,000,000." }, { status: 400 });
  if (allow(ipOf(req))) return Response.json({ error: "Too many checks from here today. Try again later." }, { status: 429 });
  const r = await pretrade(mint, usd, side);
  return Response.json(r, { status: r.error ? 502 : 200, headers: { "cache-control": "public, s-maxage=120" } });
}
