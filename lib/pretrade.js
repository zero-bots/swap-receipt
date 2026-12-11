// Before you swap: what similar trades in this token's pools paid in the last trades CoinGecko shows,
// how many look like sandwich victims, and a slippage limit taken from those fills. Real trades only.
import { getJson, plan, PUBLIC_ONCHAIN } from "./sources.js";
import { mevRate } from "./receipt.js";

const med = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };
const q = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null; };

/** Sandwich pattern in a list of pool trades: a wallet with both a buy and a sell within one slot around another wallet's trade. */
export function victims(rows) {
  const by = new Map();
  for (const x of rows) (by.get(x.tx_from_address) || by.set(x.tx_from_address, []).get(x.tx_from_address)).push(x);
  const hit = new Map(); // victim tx -> bot wallet
  for (const [w, xs] of by) {
    for (const a of xs) for (const b of xs) {
      if (a.kind === b.kind || Number(b.block_number) - Number(a.block_number) < 0 || Number(b.block_number) - Number(a.block_number) > 1) continue;
      for (const v of rows) {
        const s = Number(v.block_number);
        if (v.tx_from_address !== w && v.kind === a.kind && s >= Number(a.block_number) && s <= Number(b.block_number)) hit.set(v.tx_hash, w);
      }
    }
  }
  return hit;
}

/**
 * One pool's recent trades → cost of fills near `usd` on `side` (buy/sell of `mint`).
 * Cost of a fill = its USD price per token against the median of the other fills within ±60 s (positive = paid more than the crowd).
 */
export function analyze(rows, mint, { usd, side }) {
  const fills = rows.map((x) => {
    const buy = x.to_token_address === mint;
    const amt = Number(buy ? x.to_token_amount : x.from_token_amount), vol = Number(x.volume_in_usd);
    return { t: Date.parse(x.block_timestamp) / 1000, buy, vol, px: amt > 0 ? vol / amt : NaN, x };
  }).filter((f) => f.vol > 0 && Number.isFinite(f.px) && !f.x.is_anomalous);
  for (const f of fills) {
    const others = fills.filter((g) => g !== f && Math.abs(g.t - f.t) <= 60).map((g) => g.px);
    const ref = others.length >= 2 ? med(others) : null; // a fill alone in its minute has nothing to compare with
    f.cost = ref ? (f.buy ? f.px / ref - 1 : 1 - f.px / ref) : null;
  }
  const wantBuy = side !== "sell";
  let near = fills.filter((f) => f.buy === wantBuy && f.cost != null && f.vol >= usd / 3 && f.vol <= usd * 3);
  const sizeMatched = near.length >= 5;
  if (!sizeMatched) near = fills.filter((f) => f.buy === wantBuy && f.cost != null);
  const costs = near.map((f) => f.cost);
  const vic = victims(rows);
  const span = fills.length ? Math.max(...fills.map((f) => f.t)) - Math.min(...fills.map((f) => f.t)) : 0;
  return {
    trades: fills.length, spanMin: Math.round(span / 60), similar: near.length, sizeMatched,
    medianCost: med(costs), p90Cost: q(costs, 0.9), worstCost: costs.length ? Math.max(...costs) : null,
    sandwiched: vic.size, sandwichShare: fills.length ? vic.size / fills.length : 0, bots: mevRate(rows),
    biggest: fills.length ? Math.max(...fills.map((f) => f.vol)) : 0,
    cases: rows.filter((x) => vic.has(x.tx_hash)).sort((x, y) => Number(y.volume_in_usd) - Number(x.volume_in_usd)).slice(0, 3)
      .map((x) => ({ tx: x.tx_hash, wallet: x.tx_from_address, kind: x.kind, usd: Number(x.volume_in_usd), bot: vic.get(x.tx_hash), at: x.block_timestamp })),
  };
}

/** Slippage limit from what similar fills paid: their 90th-percentile cost plus a margin, at least 0.1 %. */
export function slippage(a) {
  if (a.p90Cost == null) return null;
  return Math.min(0.05, Math.max(0.001, Math.ceil((Math.max(a.p90Cost, 0) * 1.25 + 0.0005) * 1000) / 1000));
}

export function tips(a, liq, usd) {
  const t = [];
  if (a.sandwichShare > 0.01) t.push(`${a.sandwiched} of the last ${a.trades} trades here look sandwiched. Keep slippage tight and use a wallet or route with MEV protection.`);
  else if (a.bots && a.bots.share > 0.2) t.push(`${Math.round(a.bots.share * 100)}% of recent trades came from wallets that bought and sold within one slot (a proxy for bots). A tight slippage limit leaves them less room.`);
  if (liq && usd > liq * 0.02) t.push(`Your order is ${(usd / liq * 100).toFixed(1)}% of this pool's liquidity. Splitting it into smaller swaps usually costs less.`);
  if (!a.sizeMatched) t.push("Few recent trades were near your size, so the cost below uses all trades on your side. Treat it as rough.");
  return t;
}

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const JUP = "https://lite-api.jup.ag/swap/v1/quote";

/** Traffic light from CoinGecko token info and pool liquidity. A heuristic: each reason is shown. */
export function light(info, liq) {
  const red = [], amber = [];
  if (info?.is_honeypot === "yes") red.push("Flagged as a honeypot");
  if (info?.freeze_authority === "yes") red.push("Freeze authority is still on: tokens can be frozen");
  if (liq != null && liq < 10e3) red.push("Under $10k liquidity in the top pool");
  if (info?.mint_authority === "yes") amber.push("Mint authority is still on: supply can grow");
  const top10 = Number(info?.holders?.distribution_percentage?.top_10);
  if (top10 > 50) amber.push(`Top 10 holders own ${top10.toFixed(0)}%`);
  if (liq != null && liq >= 10e3 && liq < 100e3) amber.push("Under $100k liquidity in the top pool");
  if (info?.gt_score != null && info.gt_score < 30) amber.push(`Low GeckoTerminal score (${info.gt_score.toFixed(0)}/100)`);
  return { color: red.length ? "red" : amber.length ? "amber" : "green", reasons: [...red, ...amber] };
}

/** Hour of day (UTC) with the smallest typical price swing, from the top pool's hourly candles (last 7 days). */
export function hours(ohlcv) {
  const by = Array.from({ length: 24 }, () => []);
  for (const [t, o, h, l, c, v] of ohlcv.map((x) => x.map(Number))) if (c > 0) by[new Date(t * 1000).getUTCHours()].push({ swing: (h - l) / c, v });
  const med = (xs) => { const q = [...xs].sort((a, b) => a - b); return q.length ? q[Math.floor((q.length - 1) / 2)] : null; };
  const rows = by.map((xs, h) => ({ h, swing: med(xs.map((x) => x.swing)), vol: xs.reduce((a, x) => a + x.v, 0) / (xs.length || 1), n: xs.length }));
  const ok = rows.filter((r) => r.swing != null && r.n >= 3);
  const best = [...ok].sort((a, b) => a.swing - b.swing)[0] || null, worst = [...ok].sort((a, b) => b.swing - a.swing)[0] || null;
  return { rows, best: best?.h ?? null, worst: worst?.h ?? null };
}

async function quote(inMint, outMint, amount) {
  const r = await getJson(`${JUP}?inputMint=${inMint}&outputMint=${outMint}&amount=${Math.floor(amount)}&slippageBps=50`, { ttl: 30e3, tries: 2 });
  return r.ok && r.json?.outAmount ? { out: Number(r.json.outAmount), impact: Number(r.json.priceImpactPct), route: [...new Set((r.json.routePlan || []).map((x) => x.swapInfo?.label).filter(Boolean))] } : null;
}

/** One order vs five smaller ones, from Jupiter quotes now: what each gets back. */
async function split(mint, usd, side, dec, price) {
  if (!dec && dec !== 0) return null;
  const [inMint, outMint, amt] = side === "sell" ? [mint, USDC, (usd / price) * 10 ** dec] : [USDC, mint, usd * 1e6];
  if (!price && side === "sell") return null;
  const [one, fifth] = await Promise.all([quote(inMint, outMint, amt), quote(inMint, outMint, amt / 5)]);
  if (!one || !fifth) return null;
  const outDec = side === "sell" ? 6 : dec;
  const oneOut = one.out / 10 ** outDec, fiveOut = (fifth.out * 5) / 10 ** outDec;
  const unitUsd = side === "sell" ? 1 : price || 0;
  return { one: { out: oneOut, impact: one.impact, route: one.route }, five: { out: fiveOut, impact: fifth.impact }, gainUsd: unitUsd ? (fiveOut - oneOut) * unitUsd : null, outSymbol: side === "sell" ? "USDC" : null };
}

export async function pretrade(mint, usd, side) {
  const pl = plan(), H = { headers: pl.headers, ttl: 120e3 };
  const [pr, ir] = await Promise.all([
    getJson(`${pl.onchain}/networks/solana/tokens/${mint}/pools?page=1`, { headers: pl.headers, ttl: 600e3 }),
    getJson(`${pl.onchain}/networks/solana/tokens/${mint}/info`, { headers: pl.headers, ttl: 3600e3 }),
  ]);
  if (!pr.ok) return { error: "Could not load pools for this token." };
  const info = ir.json?.data?.attributes || null;
  const pools = (pr.json?.data || []).slice(0, 3).map((x) => {
    const base = x.relationships?.base_token?.data?.id === "solana_" + mint;
    return { address: x.attributes.address, name: x.attributes.name, dex: x.relationships?.dex?.data?.id, liq: Number(x.attributes.reserve_in_usd || 0), vol24: Number(x.attributes.volume_usd?.h24 || 0),
      price: Number(base ? x.attributes.base_token_price_usd : x.attributes.quote_token_price_usd) || null };
  });
  if (!pools.length) return { error: "No pools found for this token on Solana." };
  const pxs = pools.map((p0) => p0.price).filter(Boolean).sort((a, b) => a - b), mid = pxs.length ? pxs[Math.floor((pxs.length - 1) / 2)] : null;
  for (const p0 of pools) p0.dev = mid && p0.price ? p0.price / mid - 1 : null; // price vs the other pools right now
  const [out, hr, sp] = await Promise.all([
    Promise.all(pools.map(async (p0) => {
      const r = await getJson(`${pl.onchain}/networks/solana/pools/${p0.address}/trades`, H);
      const rows = (r.json?.data || []).map((x) => x.attributes);
      if (!rows.length) return { ...p0, a: null };
      const a = analyze(rows, mint, { usd, side });
      return { ...p0, a, slip: slippage(a), tips: tips(a, p0.liq, usd), source: `${PUBLIC_ONCHAIN}/networks/solana/pools/${p0.address}/trades`, page: `https://www.geckoterminal.com/solana/pools/${p0.address}` };
    })),
    getJson(`${pl.onchain}/networks/solana/pools/${pools[0].address}/ohlcv/hour?aggregate=1&limit=168&currency=usd&token=${mint}`, { headers: pl.headers, ttl: 1800e3 }),
    split(mint, usd, side, info?.decimals, mid).catch(() => null),
  ]);
  const scored = out.filter((x) => x.a && x.a.medianCost != null);
  const best = scored.sort((x, y) => x.a.medianCost - y.a.medianCost)[0] || null;
  const ohlcv = hr.json?.data?.attributes?.ohlcv_list || [];
  return {
    mint, usd, side, at: Math.floor(Date.now() / 1000), pools: out, best: best?.address || null,
    token: info && { symbol: info.symbol, name: info.name, holders: info.holders?.count ?? null, top10: Number(info.holders?.distribution_percentage?.top_10) || null, mint_authority: info.mint_authority, freeze_authority: info.freeze_authority, honeypot: info.is_honeypot, score: info.gt_score ?? null },
    light: light(info, pools[0].liq),
    hours: ohlcv.length ? { ...hours(ohlcv), days: Math.round(ohlcv.length / 24), pool: pools[0].name, source: `${PUBLIC_ONCHAIN}/networks/solana/pools/${pools[0].address}/ohlcv/hour?aggregate=1&limit=168&token=${mint}` } : null,
    split: sp,
  };
}
