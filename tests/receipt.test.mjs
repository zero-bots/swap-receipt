import test from "node:test";
import assert from "node:assert/strict";
import { parseSwap, summarize, SOL } from "../lib/receipt.js";

const W = "Wa11et1111111111111111111111111111111111111";
const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const TIP = "96gYZGLnJYVFmbjzopPSU6QiEV5fGqZNyN9nmNhvrZU5";
const bal = (i, mint, amount, decimals = 5) => ({ accountIndex: i, mint, owner: W, uiTokenAmount: { amount: String(amount), decimals } });

// Buy BONK with 1 SOL: fee 15000 (2 sigs? no: 1 sig, 10000 priority), 0.001 SOL Jito tip, new BONK account (rent).
const tx = {
  slot: 1, blockTime: 1700000000,
  transaction: {
    signatures: ["sig1"],
    message: {
      header: { numRequiredSignatures: 1 },
      accountKeys: [W, "bonkAta", "pool", TIP].map((pubkey) => ({ pubkey })),
      instructions: [
        { programId: "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4" },
        { programId: "11111111111111111111111111111111", parsed: { type: "transfer", info: { source: W, destination: TIP, lamports: 1_000_000 } } },
      ],
    },
  },
  meta: {
    err: null, fee: 15000,
    preBalances: [5_000_000_000, 0, 0, 0],
    postBalances: [5_000_000_000 - 1_000_000_000 - 15000 - 1_000_000 - 2039280, 2039280, 0, 0],
    preTokenBalances: [], postTokenBalances: [bal(1, BONK, 123456789)],
  },
};

test("parseSwap reads a SOL -> token buy with fees, tip and rent removed", () => {
  const s = parseSwap(tx, W);
  assert.equal(s.sold.mint, SOL);
  assert.equal(s.sold.amount, 1);
  assert.equal(s.bought.mint, BONK);
  assert.equal(s.bought.amount, 1234.56789);
  assert.deepEqual(s.fees, { network: 0.000005, priority: 0.00001, jito: 0.001 });
  assert.deepEqual(s.dex, ["Jupiter"]);
});

test("parseSwap skips failed transactions and plain transfers", () => {
  assert.equal(parseSwap({ ...tx, meta: { ...tx.meta, err: {} } }, W), null);
  const send = { ...tx, meta: { ...tx.meta, postTokenBalances: [], postBalances: [5_000_000_000 - 15000 - 1_000_000 - 1_000_000_000, 0, 1_000_000_000, 0] } };
  assert.equal(parseSwap(send, W), null);
});

test("summarize totals execution cost and fees", () => {
  const row = (gave, got, feesUsd, likely = false) => ({ exec: { gaveUsd: gave, gotUsd: got, lossUsd: gave - got, lossPct: (gave - got) / gave }, feesUsd, fees: { priority: 0, jito: 0 }, dex: ["Jupiter"], sand: { checked: true, likely }, sig: String(gave) });
  const s = summarize([row(100, 98, 0.5, true), row(200, 199, 0.5)]);
  assert.equal(s.volume, 300);
  assert.equal(s.execLoss, 3);
  assert.equal(s.total, 4);
  assert.equal(s.sandwiched, 1);
  assert.equal(s.worst.sig, "100");
});

test("score loses points for cost, sandwiches and failed transactions", async () => {
  const { score } = await import("../lib/receipt.js");
  assert.equal(score({ pct: 0, sandwiched: 0, volume: 0, fees: 0 }, { count: 0 }).value, 100);
  const s = score({ pct: 0.002, sandwiched: 1, volume: 1000, fees: 0.1 }, { count: 3 });
  assert.equal(s.value, 100 - 20 - 10 - 3);
  assert.equal(s.why.length, 3);
});

import { facts, grounded } from "../lib/ask.js";
test("ask: facts keep numbers only and grounding rejects invented figures", () => {
  const F = facts({ summary: { swaps: 3, priced: 3, volume: 1000, execLoss: 2, fees: 1, total: 3, pct: 0.003, sol: { priority: 0.001, jito: 0 }, sandwiched: 0, checked: 2, dexes: { "<script>": { n: 1, gave: 5, loss: 0 }, Raydium: { n: 2, gave: 995, loss: 2 } } }, score: { value: 82 } });
  assert.ok(!F.some((f) => f.label.includes("<script>")));
  assert.equal(F.find((f) => f.label === "Total hidden cost").value, "$3.00");
  assert.ok(grounded("You lost $3.00 in total [F6].", F).ok);
  assert.ok(!grounded("You lost $4.00 [F6].", F).ok);
  assert.ok(!grounded("You lost $3.00.", F).ok);
});

import { mevRate } from "../lib/receipt.js";
test("mevRate counts trades by wallets that buy and sell within one slot", () => {
  const t = (a, k, b) => ({ tx_from_address: a, kind: k, block_number: String(b) });
  const r = mevRate([t("bot", "buy", 10), t("bot", "sell", 11), t("me", "buy", 10), t("x", "sell", 50)]);
  assert.deepEqual(r, { trades: 4, roundTrip: 2, share: 0.5 });
  assert.equal(mevRate([]), null);
});

import { digest } from "../lib/digest.js";
test("digest shows the receipt's own numbers and handles empty and unchecked cases", () => {
  const W = "C6CAxTMVfTcSNYQCeus2JN3eM18t35NXBd3zcmybShLx";
  const d = digest({ wallet: W, summary: { priced: 2, volume: 100, total: 1.5, pct: 0.015, execLoss: 1.4, fees: 0.1, sandwiched: 1, checked: 2, backruns: 0, sol: {} }, rows: [{ sand: { likely: true }, exec: { lossUsd: 1.2 } }], score: { value: 70 } }, 1);
  assert.match(d.text, /Total: <b><code>\$1\.50<\/code><\/b> \(<code>1\.50%<\/code>\)/);
  assert.match(d.text, /1<\/code> of <code>2<\/code> swaps sandwiched, execution cost <code>\$1\.20/);
  assert.match(d.text, /70\/100<\/code> · Fair/);
  assert.equal(d.buttons[0][1].callback_data, "watch:" + W);
  assert.match(digest({ wallet: W, summary: { priced: 1, volume: 5, total: 0, pct: 0, execLoss: 0, fees: 0, sandwiched: 0, checked: 0, sol: {} }, score: { value: 100 } }, 1).text, /No swaps eligible/);
  assert.match(digest({ wallet: W, summary: { priced: 0 } }, 1).text, /No swaps found/);
});
