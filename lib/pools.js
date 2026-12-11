// Most bot-heavy Solana pools right now: CoinGecko trending pools, each pool's last 300 trades,
// share of trades by wallets that bought and sold within one slot, and trades that look sandwiched.
import { getJson, plan, PUBLIC_ONCHAIN } from "./sources.js";
import { mevRate } from "./receipt.js";
import { victims } from "./pretrade.js";

export async function botPools(n = 20) {
  const pl = plan(), H = { headers: pl.headers, ttl: 900e3 };
  const tr = await getJson(`${pl.onchain}/networks/solana/trending_pools?page=1`, H);
  if (!tr.ok) return { error: "Could not load trending pools." };
  const list = (tr.json?.data || []).slice(0, n).map((x) => ({ address: x.attributes.address, name: x.attributes.name, dex: x.relationships?.dex?.data?.id, liq: Number(x.attributes.reserve_in_usd || 0), vol24: Number(x.attributes.volume_usd?.h24 || 0) }));
  const rows = await Promise.all(list.map(async (p) => {
    const r = await getJson(`${pl.onchain}/networks/solana/pools/${p.address}/trades`, H);
    const t = (r.json?.data || []).map((x) => x.attributes);
    if (!t.length) return null;
    const m = mevRate(t), v = victims(t);
    return { ...p, trades: t.length, botShare: m?.share ?? 0, sandwiched: v.size, page: `https://www.geckoterminal.com/solana/pools/${p.address}`, source: `${PUBLIC_ONCHAIN}/networks/solana/pools/${p.address}/trades` };
  }));
  const ok = rows.filter(Boolean).sort((a, b) => b.botShare - a.botShare || b.sandwiched - a.sandwiched);
  return { at: Math.floor(Date.now() / 1000), pools: ok };
}
