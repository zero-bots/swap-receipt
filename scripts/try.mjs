// Local check: node scripts/try.mjs <wallet> [n]
import { receipt } from "../lib/receipt.js";
const r = await receipt(process.argv[2], { limit: Number(process.argv[3] || 8) });
if (r.error) { console.log(r.error); process.exit(); }
for (const x of r.rows) console.log(new Date(x.time * 1e3).toISOString().slice(5, 16), x.sold.mint.slice(0, 4), x.sold.amount.toPrecision(5), "->", x.bought.mint.slice(0, 4), x.bought.amount.toPrecision(5), x.dex.join("+"),
  x.exec ? `gave $${x.exec.gaveUsd.toFixed(2)} got $${x.exec.gotUsd.toFixed(2)} loss ${(x.exec.lossPct * 100).toFixed(2)}% band ${x.exec.band.map((v) => (v * 100).toFixed(2)).join("..")}` : "unpriced",
  "fees$", x.feesUsd?.toFixed(4), JSON.stringify(x.sand));
console.log(r.scanned, JSON.stringify(r.summary), r.advice);
