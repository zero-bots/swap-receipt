// Minimal MCP server (Streamable HTTP, JSON responses, stateless) so AI agents can ask before they swap.
import { pretrade } from "../../../lib/pretrade.js";
import { receipt } from "../../../lib/receipt.js";
import { limiter, ipOf } from "../../../lib/limit.js";

export const maxDuration = 60;
const allow = limiter({ perHour: 30, perDay: 120, daily: 3000 });
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const TOOLS = [
  { name: "estimate_swap_cost", description: "Before a Solana swap: for a token's top 3 pools, what similar fills just paid (CoinGecko pool trades), trades that look sandwiched, a slippage limit, a token risk checklist, and one order vs five from Jupiter quotes. Read-only.",
    inputSchema: { type: "object", properties: { token: { type: "string", description: "Token mint address" }, usd: { type: "number", description: "Order size in USD" }, side: { type: "string", enum: ["buy", "sell"] } }, required: ["token", "usd"] } },
  { name: "swap_receipt", description: "After swaps: a Solana wallet's recent swaps priced against CoinGecko 1-minute pool candles, with fees, Jito tips, sandwich checks and an execution score. Read-only.",
    inputSchema: { type: "object", properties: { wallet: { type: "string" }, days: { type: "number", enum: [1, 7, 30, 90] } }, required: ["wallet"] } },
];
const ok = (id, result) => Response.json({ jsonrpc: "2.0", id, result });
const err = (id, code, message) => Response.json({ jsonrpc: "2.0", id, error: { code, message } });
const text = (o) => ({ content: [{ type: "text", text: JSON.stringify(o) }] });

function slimPretrade(r) {
  if (r.error) return r;
  return { token: r.token, light: r.light, best_pool: r.best, split: r.split, calmest_hour_utc: r.hours?.best ?? null,
    pools: r.pools.filter((p) => p.a).map((p) => ({ pool: p.address, name: p.name, dex: p.dex, liquidity_usd: p.liq, typical_cost: p.a.medianCost, p90_cost: p.a.p90Cost, sandwiched: p.a.sandwiched, trades: p.a.trades, slippage_limit: p.slip, tips: p.tips })),
    source: "CoinGecko onchain API (pool trades, token info, hourly OHLCV) and Jupiter quotes", at: r.at };
}
function slimReceipt(r) {
  if (r.error) return r;
  return { wallet: r.wallet, days: r.days, summary: { swaps: r.summary.priced, volume_usd: r.summary.volume, hidden_cost_usd: r.summary.total, hidden_cost_pct: r.summary.pct, fees_usd: r.summary.fees, sandwiched: r.summary.sandwiched, checked: r.summary.checked }, score: r.score, advice: r.advice,
    swaps: r.rows.slice(0, 10).map((x) => ({ tx: x.sig, time: x.time, cost_usd: x.exec?.lossUsd ?? null, cost_pct: x.exec?.lossPct ?? null, sandwiched: !!x.sand?.likely })), url: `https://receipt.zerobots.network/?wallet=${r.wallet}` };
}

export async function GET() {
  return Response.json({ name: "swap-receipt", transport: "streamable-http (POST JSON-RPC)", tools: TOOLS.map((t) => t.name) });
}

export async function POST(req) {
  let m; try { m = await req.json(); } catch { return err(null, -32700, "Parse error"); }
  if (Array.isArray(m)) return err(null, -32600, "Batching not supported");
  const { id = null, method, params = {} } = m || {};
  if (method?.startsWith("notifications/")) return new Response(null, { status: 202 });
  if (method === "initialize") return ok(id, { protocolVersion: params.protocolVersion || "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "swap-receipt", version: "1.0.0" } });
  if (method === "ping") return ok(id, {});
  if (method === "tools/list") return ok(id, { tools: TOOLS });
  if (method !== "tools/call") return err(id, -32601, "Method not found");
  if (allow(ipOf(req))) return ok(id, { isError: true, ...text({ error: "Rate limit: try again later." }) });
  const a = params.arguments || {};
  if (params.name === "estimate_swap_cost") {
    const usd = Number(a.usd);
    if (!ADDR.test(a.token || "") || !(usd >= 1 && usd <= 1e7)) return ok(id, { isError: true, ...text({ error: "token must be a Solana mint and usd between 1 and 10,000,000" }) });
    return ok(id, text(slimPretrade(await pretrade(a.token, usd, a.side === "sell" ? "sell" : "buy"))));
  }
  if (params.name === "swap_receipt") {
    if (!ADDR.test(a.wallet || "")) return ok(id, { isError: true, ...text({ error: "wallet must be a Solana address" }) });
    const days = [1, 7, 30, 90].includes(+a.days) ? +a.days : 30;
    return ok(id, text(slimReceipt(await receipt(a.wallet, { limit: 30, days }))));
  }
  return err(id, -32602, "Unknown tool");
}
