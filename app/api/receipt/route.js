import { receipt, txReceipt, multiReceipt } from "../../../lib/receipt.js";
import { limiter, ipOf } from "../../../lib/limit.js";
import { recordSandwiches } from "../../../lib/kv.js";
import { after } from "next/server";

export const maxDuration = 120;
const allow = limiter({ perHour: 20, perDay: 60, daily: 2000 });
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

const SIG = /^[1-9A-HJ-NP-Za-km-z]{64,90}$/;

export async function GET(req) {
  const tx = new URL(req.url).searchParams.get("tx")?.trim() || "";
  if (tx) {
    if (!SIG.test(tx)) return Response.json({ error: "That is not a Solana transaction signature." }, { status: 400 });
    if (allow(ipOf(req))) return Response.json({ error: "Too many receipts from here today. Try again later." }, { status: 429 });
    const r = await txReceipt(tx);
    if (!r.error) after(() => recordSandwiches(r.rows).catch(() => {}));
    return Response.json(r, { status: r.error ? 400 : 200, headers: { "cache-control": "public, s-maxage=3600" } });
  }
  const w = new URL(req.url).searchParams.get("wallet")?.trim() || "";
  if (w.includes(",")) {
    const ws = [...new Set(w.split(",").map((x) => x.trim()).filter(Boolean))];
    if (ws.length > 5 || !ws.every((x) => ADDR.test(x))) return Response.json({ error: "Up to 5 Solana wallet addresses, separated by commas." }, { status: 400 });
    if (allow(ipOf(req))) return Response.json({ error: "Too many receipts from here today. Try again later." }, { status: 429 });
    const days = [1, 7, 30, 90].includes(+new URL(req.url).searchParams.get("days")) ? +new URL(req.url).searchParams.get("days") : 30;
    const r = await multiReceipt(ws, { days });
    if (!r.error) after(() => recordSandwiches(r.rows).catch(() => {}));
    return Response.json(r, { status: r.error ? 502 : 200, headers: { "cache-control": "public, s-maxage=300" } });
  }
  if (!ADDR.test(w)) return Response.json({ error: "That is not a Solana wallet address." }, { status: 400 });
  const why = allow(ipOf(req));
  if (why) return Response.json({ error: "Too many receipts from here today. Try again later." }, { status: 429 });
  const days = [1, 7, 30, 90].includes(+new URL(req.url).searchParams.get("days")) ? +new URL(req.url).searchParams.get("days") : 30;
  const r = await receipt(w, { limit: 30, days });
  if (!r.error) after(() => recordSandwiches(r.rows).catch(() => {}));
  return Response.json(r, { status: r.error ? 502 : 200, headers: { "cache-control": "public, s-maxage=300" } });
}
