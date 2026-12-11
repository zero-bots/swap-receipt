// Extra patterns drawn only from the receipt's own rows (no new data).
const STABLE = new Set(["EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB"]);

export function insights(rows) {
  const priced = rows.filter((r) => r.exec && Number.isFinite(r.exec.lossPct));
  const by = (key) => {
    const m = new Map();
    for (const r of priced) { const k = key(r); const o = m.get(k) || { k, n: 0, gave: 0, loss: 0 }; o.n++; o.gave += r.exec.gaveUsd; o.loss += r.exec.lossUsd; m.set(k, o); }
    return [...m.values()].map((o) => ({ ...o, pct: o.gave ? o.loss / o.gave : null }));
  };
  // Best and worst fills.
  const sorted = [...priced].sort((a, b) => a.exec.lossPct - b.exec.lossPct);
  const pick = (r) => r && { sig: r.sig, time: r.time, lossPct: r.exec.lossPct, lossUsd: r.exec.lossUsd };
  // Cost by token (the non-SOL, non-stable side) and by UTC day.
  const tokens = by((r) => r.token).sort((a, b) => b.gave - a.gave);
  // Average price paid and received per token (USD market value of the other side / token amount).
  for (const t of tokens) {
    const buys = priced.filter((r) => t.k && r.bought?.mint === t.k), sells = priced.filter((r) => t.k && r.sold?.mint === t.k);
    const avg = (xs, usdOf, amt) => { const a = xs.reduce((s, r) => s + amt(r), 0); return a > 0 ? xs.reduce((s, r) => s + usdOf(r), 0) / a : null; };
    t.avgBuy = avg(buys, (r) => r.exec.gaveUsd, (r) => r.bought.amount); t.buys = buys.length;
    t.avgSell = avg(sells, (r) => r.exec.gotUsd, (r) => r.sold.amount); t.sells = sells.length;
  }
  const days = by((r) => (r.time != null ? new Date(r.time * 1000).toISOString().slice(0, 10) : "?")).filter((d) => d.k !== "?").sort((a, b) => a.k.localeCompare(b.k));
  // Stablecoin to stablecoin swaps that cost more than 0.2%.
  const stable = priced.filter((r) => r.sold && STABLE.has(r.sold.mint) && STABLE.has(r.bought.mint) && r.exec.lossPct > 0.002).map(pick);
  // Round trips: A -> B, then B -> A within 24 h. Cost = what came back short of what went out, in token A.
  const trips = [];
  const asc = rows.filter((r) => r.time != null && r.sold && r.bought).sort((a, b) => a.time - b.time), used = new Set();
  for (let i = 0; i < asc.length; i++) {
    const a = asc[i]; if (used.has(a.sig)) continue;
    for (let j = i + 1; j < asc.length; j++) {
      const b = asc[j];
      if (b.time - a.time > 86400) break;
      // Same tokens back, and (within 2%) the same amount of the middle token, so it is one trade undone, not two unrelated ones.
      if (used.has(b.sig) || b.sold.mint !== a.bought.mint || b.bought.mint !== a.sold.mint || Math.abs(b.sold.amount / a.bought.amount - 1) > 0.02) continue;
      const back = b.bought.amount / a.sold.amount - 1; // share of token A gained (+) or lost (-)
      const px = a.exec && a.sold.amount ? a.exec.gaveUsd / a.sold.amount : null;
      trips.push({ out: a.sig, back: b.sig, minutes: Math.round((b.time - a.time) / 60), mint: a.sold.mint, change: back, usd: px != null ? (b.bought.amount - a.sold.amount) * px : null, costUsd: (a.exec?.lossUsd || 0) + (b.exec?.lossUsd || 0) + (a.feesUsd || 0) + (b.feesUsd || 0) });
      used.add(a.sig); used.add(b.sig); break;
    }
  }
  // Against the crowd: your fill vs other fills of the same token in the same pool within ±20 s.
  const crowd = priced.filter((r) => r.crowd?.n >= 3).map((r) => ({ sig: r.sig, vs: r.crowd.vs }));
  return {
    best: pick(sorted[0]), worst: pick(sorted[sorted.length - 1]), tokens, days, stable, trips,
    crowd: crowd.length ? { n: crowd.length, better: crowd.filter((x) => x.vs < 0).length, median: crowd.map((x) => x.vs).sort((a, b) => a - b)[Math.floor((crowd.length - 1) / 2)] } : null,
  };
}
