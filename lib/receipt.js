// Swap Receipt: what a wallet's recent Solana swaps really cost.
// 1) Solana RPC: the wallet's recent transactions -> simple swaps (one token out, one token in),
//    network fee, priority fee and Jito tip, read from the transaction itself.
// 2) CoinGecko onchain: the 1-minute pool candle at the swap's time prices both sides, so
//    "market value given" vs "market value received" is the execution cost (DEX fee + price impact + slippage).
// 3) CoinGecko pool trades in the same slot: another wallet buying just before and selling just after
//    in the same pool is the sandwich pattern.
import { plan, getJson, rpc, PUBLIC_ONCHAIN } from "./sources.js";
import { insights } from "./insights.js";

export const SOL = "So11111111111111111111111111111111111111112";
const STABLE = new Set(["EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB"]);
const SOL_POOL = "58oQChx4yWmvKdwLLZzBi4ChoCc2fqCUWBkwMihLYQo2"; // Raydium SOL/USDC, a deep reference pool
const RENT = 2039280; // lamports locked by a new token account
export const JITO_TIP = new Set([
  "96gYZGLnJYVFmbjzopPSU6QiEV5fGqZNyN9nmNhvrZU5", "HFqU5x63VTqvQss8hp11i4wVV8bD44PvwucfZ2bU7gRe",
  "Cw8CFyM9FkoMi7K7Crf6HNQqf4uEMzpKw6QNghXLvLkY", "ADaUMid9yfUytqMBgopwjb2DTLSokTSzL1zt6iGPaS49",
  "DfXygSm4jCyNCybVYYK6DwvWqjKee8pbDmJGcLWNDXjh", "ADuUkR4vqLUMWXxW9gh6D6L8pMSawimctcNZ5pGwDcEt",
  "DttWaMuVvTiduZRnguLF7jNxTgiMBZ1hyAumKUiL2KRL", "3AVi9Tg9Uo68tJfuvoKvqKNWKkC5wPdSSdeBnizKZ6jT",
]);
const DEX = {
  JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4: "Jupiter", "675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8": "Raydium AMM",
  CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK: "Raydium CLMM", CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C: "Raydium CPMM",
  whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc: "Orca", LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo: "Meteora DLMM",
  "Eo7WjKq67rjJQSZxS6z3YkapzY3eMj6Xy8X5EQVn5UaB": "Meteora AMM", pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA: "PumpSwap",
  "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P": "pump.fun", LanMV9sAd7wArD4vJFi2qDdfnVhFxYSUg6eADduJ3uj: "Raydium LaunchLab",
};

/** Read one parsed transaction into a simple swap, or null when it is not one token out and one token in. */
export function parseSwap(tx, wallet) {
  if (!tx?.meta || tx.meta.err) return null;
  const m = tx.meta, msg = tx.transaction.message;
  const keys = msg.accountKeys.map((k) => (typeof k === "string" ? k : k.pubkey));
  const me = keys.indexOf(wallet);
  if (me < 0) return null;
  const payer = me === 0;
  const all = [...msg.instructions, ...(m.innerInstructions || []).flatMap((x) => x.instructions)];
  const tip = msg.instructions.filter((x) => x.parsed?.type === "transfer" && x.parsed.info.source === wallet && JITO_TIP.has(x.parsed.info.destination))
    .reduce((s, x) => s + Number(x.parsed.info.lamports), 0);
  const sigs = msg.header?.numRequiredSignatures ?? tx.transaction.signatures?.length ?? 1;
  const fee = payer ? m.fee : 0, base = payer ? 5000 * sigs : 0;

  const d = new Map(), dec = new Map(), pre = new Set(), post = new Set();
  for (const b of m.preTokenBalances || []) if (b.owner === wallet) { d.set(b.mint, (d.get(b.mint) || 0n) - BigInt(b.uiTokenAmount.amount)); dec.set(b.mint, b.uiTokenAmount.decimals); pre.add(b.accountIndex); }
  for (const b of m.postTokenBalances || []) if (b.owner === wallet) { d.set(b.mint, (d.get(b.mint) || 0n) + BigInt(b.uiTokenAmount.amount)); dec.set(b.mint, b.uiTokenAmount.decimals); post.add(b.accountIndex); }
  // Native SOL moved by the swap = balance change, minus fee, tip and token-account rent paid or refunded.
  const opened = [...post].filter((i) => !pre.has(i) && keys[i] !== undefined).length;
  const closed = [...pre].filter((i) => !post.has(i)).length;
  const native = BigInt(m.postBalances[me] - m.preBalances[me] + fee + tip + RENT * opened - RENT * closed);
  d.set(SOL, (d.get(SOL) || 0n) + native); dec.set(SOL, 9);

  const legs = [...d].filter(([mint, v]) => (mint === SOL ? v > 20000n || v < -20000n : v !== 0n)); // ignore SOL dust under 0.00002
  const out = legs.filter(([, v]) => v < 0n), inn = legs.filter(([, v]) => v > 0n);
  if (out.length !== 1 || inn.length !== 1) return null;
  const amt = ([mint, v]) => ({ mint, amount: Number(v < 0n ? -v : v) / 10 ** dec.get(mint) });
  const dex = [...new Set(all.map((x) => DEX[x.programId]).filter(Boolean))];
  return {
    sig: tx.transaction.signatures[0], slot: tx.slot, time: tx.blockTime,
    sold: amt(out[0]), bought: amt(inn[0]), dex,
    fees: { network: base / 1e9, priority: Math.max(0, fee - base) / 1e9, jito: tip / 1e9 },
  };
}

/** Recent simple swaps of a wallet (newest first). */
export async function walletSwaps(wallet, { limit = 40, days = 30 } = {}) {
  const s = await rpc("getSignaturesForAddress", [wallet, { limit: Math.min(limit * 2, 100) }], { ttl: 30_000 });
  if (!s.ok) return { error: "Could not read this wallet from Solana RPC.", swaps: [] };
  const since = Date.now() / 1000 - days * 86400;
  const recent = (s.json || []).filter((x) => x.blockTime >= since);
  const sigs = recent.filter((x) => !x.err).map((x) => x.signature);
  // Failed transactions still pay their fee: read the fee of each (capped) to show what was wasted.
  const failedSigs = recent.filter((x) => x.err).map((x) => x.signature).slice(0, 40);
  const failedTx = await Promise.all(failedSigs.map((sig) => rpc("getTransaction", [sig, { maxSupportedTransactionVersion: 1, encoding: "jsonParsed" }], { ttl: 3600e3 })));
  const failed = { count: recent.filter((x) => x.err).length, feesSol: failedTx.reduce((a, t) => {
    const k = t.json?.transaction?.message?.accountKeys?.[0]; const payer = typeof k === "string" ? k : k?.pubkey;
    return a + (t.ok && payer === wallet ? t.json.meta.fee : 0); }, 0) / 1e9, read: failedSigs.length };
  const swaps = [];
  for (let i = 0; i < sigs.length && swaps.length < limit; i += 8) {
    const txs = await Promise.all(sigs.slice(i, i + 8).map((sig) =>
      rpc("getTransaction", [sig, { maxSupportedTransactionVersion: 1, encoding: "jsonParsed" }], { ttl: 3600e3 })));
    for (const t of txs) { const sw = t.ok && parseSwap(t.json, wallet); if (sw) swaps.push(sw); }
  }
  return { scanned: sigs.length, swaps: swaps.slice(0, limit), failed };
}

const p = () => plan();
const H = (ttl = 600e3) => ({ headers: p().headers, ttl });

async function topPool(mint) {
  const r = await getJson(`${p().onchain}/networks/solana/tokens/${mint}/pools?page=1`, H(3600e3));
  const pool = r.json?.data?.[0];
  return pool ? { address: pool.attributes.address, name: pool.attributes.name, dex: pool.relationships?.dex?.data?.id } : null;
}

/** The 1-minute USD candle of `mint` in `pool` that contains time t: { o,h,l,c,mid } or null. */
async function candle(pool, mint, t) {
  const r = await getJson(`${p().onchain}/networks/solana/pools/${pool}/ohlcv/minute?aggregate=1&limit=2&currency=usd&token=${mint}&before_timestamp=${t}`, H(86400e3));
  const row = (r.json?.data?.attributes?.ohlcv_list || []).find((x) => x[0] <= t && t < x[0] + 60) || r.json?.data?.attributes?.ohlcv_list?.[0];
  if (!row) return null;
  const [, o, h, l, c] = row.map(Number);
  return { o, h, l, c, mid: (h + l + c) / 3, at: row[0] };
}

async function priceAt(mint, t, pools) {
  if (STABLE.has(mint)) return { mid: 1, l: 1, h: 1, pool: null, stable: true };
  const pool = mint === SOL ? { address: SOL_POOL, name: "SOL / USDC" } : (pools.get(mint) || (pools.set(mint, await topPool(mint)), pools.get(mint)));
  if (!pool) return null;
  const c = await candle(pool.address, mint, t);
  return c && { ...c, pool };
}

/** Pool MEV proxy: share of trades in the window made by wallets that bought and sold within one slot. */
export function mevRate(rows) {
  const by = new Map();
  for (const x of rows) (by.get(x.tx_from_address) || by.set(x.tx_from_address, []).get(x.tx_from_address)).push(x);
  let bot = 0;
  for (const xs of by.values()) {
    const rt = xs.some((a) => xs.some((b) => a.kind !== b.kind && Math.abs(Number(a.block_number) - Number(b.block_number)) <= 1));
    if (rt) bot += xs.length;
  }
  return rows.length ? { trades: rows.length, roundTrip: bot, share: bot / rows.length } : null;
}

/** Same-slot trades in the pool: who traded right around this swap, and does it look like a sandwich? */
async function sandwich(pool, sw, wallet, token, myPx) {
  const pl = p();
  const url = pl.name === "pro"
    ? `${pl.onchain}/networks/solana/pools/${pool}/trades/range?from=${sw.time - 20}&to=${sw.time + 20}&per_page=300`
    : `${pl.onchain}/networks/solana/pools/${pool}/trades`; // keyless: last 24 h only
  const r = await getJson(url, { headers: pl.headers, ttl: 3600e3 });
  if (!r.ok) return { checked: false };
  const rows = (r.json?.data || []).map((x) => x.attributes);
  const mine = rows.find((x) => x.tx_hash === sw.sig);
  if (!mine) return { checked: rows.length > 0 && pl.name === "pro", inPool: false };
  const near = rows.filter((x) => Math.abs(Number(x.block_number) - sw.slot) <= 1 && x.tx_from_address !== wallet);
  const by = new Map();
  for (const x of near) (by.get(x.tx_from_address) || by.set(x.tx_from_address, []).get(x.tx_from_address)).push(x);
  const hit = [...by].find(([, xs]) => xs.some((x) => x.kind === mine.kind) && xs.some((x) => x.kind !== mine.kind));
  const legs = hit ? hit[1].map((x) => ({ tx: x.tx_hash, kind: x.kind, usd: Number(x.volume_in_usd || 0), slot: Number(x.block_number) })) : [];
  // Bot gross profit estimate: what its sells brought in minus what its buys cost, in USD at trade time.
  // Only shown when the bot's buys and sells roughly balance (within 10%); otherwise it is open inventory, not profit.
  const sold = legs.filter((x) => x.kind === "sell").reduce((a, x) => a + x.usd, 0), bought = legs.filter((x) => x.kind === "buy").reduce((a, x) => a + x.usd, 0);
  const botGross = Math.abs(sold - bought) <= 0.1 * Math.max(sold, bought) ? sold - bought : null;
  // Possible back-run: another wallet trading the opposite way in the same or next slot, with no leg before (not a sandwich).
  const after = near.filter((x) => x.kind !== mine.kind && Number(x.block_number) >= sw.slot && x.tx_from_address !== hit?.[0]);
  // Your price per token vs other fills of the same kind within ±20 s (positive = you paid more / got less).
  const eff = (x) => { const amt = Number(x.to_token_address === token ? x.to_token_amount : x.from_token_amount); return amt > 0 ? Number(x.volume_in_usd) / amt : null; };
  const others = rows.filter((x) => x.tx_hash !== sw.sig && x.kind === mine.kind && Math.abs(Date.parse(x.block_timestamp) / 1000 - sw.time) <= 20 && (x.to_token_address === token || x.from_token_address === token)).map(eff).filter((v) => v > 0).sort((a, b) => a - b);
  const cm = others.length ? others[Math.floor((others.length - 1) / 2)] : null;
  const crowd = cm && myPx ? { n: others.length, median: cm, mine: myPx, vs: mine.kind === "buy" ? myPx / cm - 1 : 1 - myPx / cm } : null;
  return {
    checked: true, inPool: true, sameSlot: near.length, crowd,
    backrun: hit ? null : after.length ? { wallet: after[0].tx_from_address, tx: after[0].tx_hash, usd: Number(after[0].volume_in_usd || 0) } : null,
    poolMev: mevRate(rows),
    likely: !!hit, attacker: hit?.[0] || null, legs, botGross: hit ? botGross : null,
    attackerUsd: legs.reduce((s, x) => s + x.usd, 0),
  };
}

/** Price one swap: market value given vs received at that minute, plus fees and the sandwich check. */
export async function priceSwap(sw, wallet, pools = new Map(), solPrice) {
  const [a, b] = await Promise.all([priceAt(sw.sold.mint, sw.time, pools), priceAt(sw.bought.mint, sw.time, pools)]);
  const sp = solPrice ?? (sw.sold.mint === SOL ? a : sw.bought.mint === SOL ? b : await priceAt(SOL, sw.time, pools));
  const feesSol = sw.fees.network + sw.fees.priority + sw.fees.jito;
  const feesUsd = sp ? feesSol * sp.mid : null;
  let exec = null;
  if (a && b) {
    const gave = sw.sold.amount * a.mid, got = sw.bought.amount * b.mid;
    // Band: the best and worst the minute's candles allow, so a judge can see how sure the number is.
    const lo = 1 - (sw.bought.amount * b.h) / (sw.sold.amount * a.l), hi = 1 - (sw.bought.amount * b.l) / (sw.sold.amount * a.h);
    exec = { gaveUsd: gave, gotUsd: got, lossUsd: gave - got, lossPct: gave > 0 ? (gave - got) / gave : null, band: [lo, hi] };
  }
  const token = sw.sold.mint === SOL || STABLE.has(sw.sold.mint) ? sw.bought.mint : sw.sold.mint;
  const pool = token === SOL ? { address: SOL_POOL } : pools.get(token) || await topPool(token);
  // Your USD price per token of `token`: the other side's market value over the token amount.
  const myPx = exec ? (sw.bought.mint === token ? exec.gaveUsd / sw.bought.amount : exec.gotUsd / sw.sold.amount) : null;
  const sand = pool ? await sandwich(pool.address, sw, wallet, token, myPx) : { checked: false };
  return {
    ...sw, exec, feesUsd, sand, token, crowd: sand.crowd || null,
    prices: { sold: a && { mid: a.mid, l: a.l, h: a.h, pool: a.pool?.address || null }, bought: b && { mid: b.mid, l: b.l, h: b.h, pool: b.pool?.address || null } },
    sources: {
      tx: `https://solscan.io/tx/${sw.sig}`,
      candle: pool ? `${PUBLIC_ONCHAIN}/networks/solana/pools/${pool.address}/ohlcv/minute?aggregate=1&limit=2&token=${token}&before_timestamp=${sw.time}` : null,
      trades: pool ? `https://www.geckoterminal.com/solana/pools/${pool.address}` : null,
    },
  };
}

/** Totals for the receipt. */
export function summarize(rows) {
  const priced = rows.filter((r) => r.exec && Number.isFinite(r.exec.lossUsd));
  const sum = (f) => rows.reduce((s, r) => s + (f(r) || 0), 0);
  const volume = priced.reduce((s, r) => s + r.exec.gaveUsd, 0);
  const execLoss = priced.reduce((s, r) => s + r.exec.lossUsd, 0);
  const fees = sum((r) => r.feesUsd);
  const tips = sum((r) => r.fees.jito), prio = sum((r) => r.fees.priority);
  const worst = [...priced].sort((x, y) => y.exec.lossPct - x.exec.lossPct)[0] || null;
  const dexes = {};
  for (const r of priced) for (const d of r.dex.length ? r.dex : ["Other"]) {
    const o = (dexes[d] ||= { n: 0, gave: 0, loss: 0 }); o.n++; o.gave += r.exec.gaveUsd; o.loss += r.exec.lossUsd;
  }
  return {
    swaps: rows.length, priced: priced.length, volume, execLoss, fees, total: execLoss + fees,
    pct: volume ? (execLoss + fees) / volume : null, sol: { priority: prio, jito: tips },
    sandwiched: rows.filter((r) => r.sand?.likely).length, backruns: rows.filter((r) => r.sand?.backrun).length,
    mevPools: rows.filter((r) => r.sand?.poolMev?.share > 0.2).length, checked: rows.filter((r) => r.sand?.inPool).length,
    worst: worst && { sig: worst.sig, lossPct: worst.exec.lossPct, lossUsd: worst.exec.lossUsd },
    dexes, sizes: buckets(priced), hours: byHour(priced),
    // What the sandwiched swaps lost against the market (the bots' take shows up here).
    sandLoss: rows.filter((r) => r.sand?.likely && r.exec).reduce((a, r) => a + Math.max(r.exec.lossUsd, 0), 0),
    pace: pace(rows, execLoss + fees),
    insights: insights(rows),
  };
}

/** Hidden cost per year at this wallet's pace: total over the time these swaps span (at least one day). */
export function pace(rows, total) {
  const ts = rows.map((r) => r.time).filter((t) => t != null);
  if (ts.length < 3) return null;
  const days = Math.max(1, (Math.max(...ts) - Math.min(...ts)) / 86400);
  return { days, perYear: (total / days) * 365 };
}

/** Each swap valued today: what you got minus what you gave, both at today's price. Prices from CoinGecko token data. */
export function sinceThen(rows, tokens) {
  let n = 0, net = 0;
  for (const r of rows) {
    const a = tokens[r.sold.mint]?.price ?? (STABLE.has(r.sold.mint) ? 1 : null), b = tokens[r.bought.mint]?.price ?? (STABLE.has(r.bought.mint) ? 1 : null);
    if (a == null || b == null) continue;
    r.today = { gotUsd: r.bought.amount * b, gaveUsd: r.sold.amount * a };
    r.today.net = r.today.gotUsd - r.today.gaveUsd;
    n++; net += r.today.net;
  }
  return n ? { swaps: n, net } : null;
}

/** Plain-language tips drawn only from this wallet's numbers. */
export function advice(s, rows) {
  const out = [];
  const big = rows.filter((r) => r.exec?.lossPct > 0.02);
  if (big.length) out.push(`${big.length} swap${big.length > 1 ? "s" : ""} lost more than 2% against the market price. Check the price impact before you confirm, or split large orders.`);
  if (s.sandwiched) out.push(`${s.sandwiched} swap${s.sandwiched > 1 ? "s were" : " was"} likely sandwiched. Lower your slippage setting and use a wallet or RPC with MEV protection.`);
  if (s.sol.jito + s.sol.priority > 0 && s.fees > 0.5 * Math.max(s.execLoss, 0) && s.fees > 1) out.push(`Priority fees and tips cost more than the trades' price impact. A lower priority setting would likely be enough.`);
  if (!out.length && s.priced) out.push("Your swaps filled close to the market price. Nothing to fix here.");
  return out;
}

export async function receipt(wallet, opts = {}) {
  const [{ swaps, scanned, error, failed }, rent] = await Promise.all([walletSwaps(wallet, opts), reclaimable(wallet)]);
  if (error) return { error };
  const pools = new Map();
  const rows = [];
  for (let i = 0; i < swaps.length; i += 4) rows.push(...(await Promise.all(swaps.slice(i, i + 4).map((s) => priceSwap(s, wallet, pools)))));
  const summary = summarize(rows), tokens = await symbols(rows);
  summary.today = sinceThen(rows, tokens);
  return { wallet, days: opts.days || 30, scanned, rows, summary, failed, rent, score: score(summary, failed), tokens, advice: advice(summary, rows), plan: plan().name, at: Math.floor(Date.now() / 1000) };
}

/** One receipt for up to 5 wallets: each wallet read as usual (fewer swaps each), rows merged and summed. */
export async function multiReceipt(wallets, opts = {}) {
  const per = Math.max(8, Math.floor(30 / wallets.length));
  const rs = await Promise.all(wallets.map((w) => receipt(w, { ...opts, limit: per })));
  const bad = rs.find((r) => r.error);
  if (bad) return { error: bad.error };
  const rows = rs.flatMap((r) => r.rows.map((x) => ({ ...x, wallet: r.wallet }))).sort((a, b) => b.time - a.time);
  const failed = { count: rs.reduce((a, r) => a + r.failed.count, 0), feesSol: rs.reduce((a, r) => a + r.failed.feesSol, 0), read: rs.reduce((a, r) => a + r.failed.read, 0) };
  const rent = { count: rs.reduce((a, r) => a + (r.rent?.count || 0), 0), sol: rs.reduce((a, r) => a + (r.rent?.sol || 0), 0) };
  const tokens = Object.assign({}, ...rs.map((r) => r.tokens));
  const summary = summarize(rows);
  summary.today = sinceThen(rows, tokens);
  return { wallet: wallets[0], wallets, days: opts.days || 30, scanned: rs.reduce((a, r) => a + r.scanned, 0), rows, summary, failed, rent, score: score(summary, failed), tokens, advice: advice(summary, rows), plan: plan().name, at: Math.floor(Date.now() / 1000),
    perWallet: rs.map((r) => ({ wallet: r.wallet, swaps: r.summary.priced, volume: r.summary.volume, total: r.summary.total, pct: r.summary.pct, score: r.score.value })) };
}

/** Receipt for one swap, by transaction signature: the same pricing and sandwich check, for the signer's wallet. */
export async function txReceipt(sig) {
  const t = await rpc("getTransaction", [sig, { maxSupportedTransactionVersion: 1, encoding: "jsonParsed" }], { ttl: 3600e3 });
  if (!t.ok || !t.json) return { error: "Could not find that transaction on Solana." };
  const k = t.json.transaction.message.accountKeys[0], wallet = typeof k === "string" ? k : k.pubkey;
  const sw = parseSwap(t.json, wallet);
  if (!sw) return { error: "That transaction is not a simple swap (one token out, one token in) for its signer." };
  const rows = [await priceSwap(sw, wallet)];
  const summary = summarize(rows), failed = { count: 0, feesSol: 0, read: 0 }, tokens = await symbols(rows);
  summary.today = sinceThen(rows, tokens);
  return { wallet, tx: sig, days: null, scanned: 1, rows, summary, failed, rent: null, score: score(summary, failed), tokens, advice: advice(summary, rows), plan: plan().name, at: Math.floor(Date.now() / 1000) };
}

/** mint -> { symbol, image } for the tokens on the receipt (one CoinGecko call per 30 tokens). */
async function symbols(rows) {
  const mints = [...new Set(rows.flatMap((r) => [r.sold.mint, r.bought.mint]))];
  const out = {};
  for (let i = 0; i < mints.length; i += 30) {
    const r = await getJson(`${p().onchain}/networks/solana/tokens/multi/${mints.slice(i, i + 30).join(",")}`, H(300e3));
    for (const t of r.json?.data || []) out[t.attributes.address] = { symbol: t.attributes.symbol, image: /^https:\/\//.test(t.attributes.image_url || "") ? t.attributes.image_url : null /* GeckoTerminal sends "missing*.png" when there is no logo */, price: Number(t.attributes.price_usd) || null };
  }
  return out;
}

const SIZES = [["Under $100", 0, 100], ["$100 to $1k", 100, 1e3], ["$1k to $10k", 1e3, 1e4], ["Over $10k", 1e4, Infinity]];
function buckets(priced) {
  return SIZES.map(([name, lo, hi]) => {
    const xs = priced.filter((r) => r.exec.gaveUsd >= lo && r.exec.gaveUsd < hi);
    const gave = xs.reduce((a, r) => a + r.exec.gaveUsd, 0), loss = xs.reduce((a, r) => a + r.exec.lossUsd, 0);
    // worst: the costliest fill in this size band, a guide for the slippage limit to set.
    return { name, n: xs.length, gave, loss, pct: gave ? loss / gave : null, worst: xs.length ? Math.max(...xs.map((r) => r.exec.lossPct)) : null };
  });
}
/** Cost by UTC hour of day: [{ h, n, pct }]. */
function byHour(priced) {
  return Array.from({ length: 24 }, (_, h) => {
    const xs = priced.filter((r) => new Date(r.time * 1000).getUTCHours() === h);
    const gave = xs.reduce((a, r) => a + r.exec.gaveUsd, 0), loss = xs.reduce((a, r) => a + r.exec.lossUsd, 0);
    return { h, n: xs.length, pct: gave ? loss / gave : null };
  });
}

/**
 * Execution score 0-100 with the reasons that cost points. Weights are ours, shown on the page:
 * cost: -10 per 0.1% of volume (max -50); sandwiches: -10 each (max -30); failed: -1 per failed tx (max -10);
 * fees and tips above 0.05% of volume: -10.
 */
export function score(s, failed) {
  const why = [];
  let v = 100;
  const costPct = Math.max(s.pct || 0, 0);
  const c = Math.min(50, Math.round((costPct / 0.001) * 10));
  if (c) why.push([-c, `Hidden cost is ${(costPct * 100).toFixed(2)}% of what you swapped`]);
  const sw = Math.min(30, 10 * s.sandwiched);
  if (sw) why.push([-sw, `${s.sandwiched} likely sandwich${s.sandwiched > 1 ? "es" : ""}`]);
  const f = Math.min(10, failed?.count || 0);
  if (f) why.push([-f, `${failed.count} failed transaction${failed.count > 1 ? "s" : ""}`]);
  if (s.volume && s.fees / s.volume > 0.0005) why.push([-10, "Fees and tips above 0.05% of volume"]);
  for (const [d] of why) v += d;
  return { value: Math.max(0, v), why };
}

/** Empty token accounts still hold rent. Closing them returns it to the wallet. */
export async function reclaimable(wallet) {
  const progs = ["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"];
  const rs = await Promise.all(progs.map((programId) => rpc("getTokenAccountsByOwner", [wallet, { programId }, { encoding: "jsonParsed" }], { ttl: 300e3, timeout: 15000 })));
  if (!rs.some((r) => r.ok)) return null;
  const empty = rs.flatMap((r) => r.json?.value || []).filter((a) => a.account.data?.parsed?.info?.tokenAmount?.amount === "0");
  return { count: empty.length, sol: empty.reduce((a, x) => a + x.account.lamports, 0) / 1e9 };
}
