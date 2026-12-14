// Ask AI: answers about one receipt from numbered facts. The model only words; numbers must come from facts.
export const MODEL = "claude-haiku-5-5";
const num = (v) => (Number.isFinite(+v) ? +v : null);
const usd = (v) => (v == null ? "n/a" : (v < 0 ? "-$" : "$") + Math.abs(v).toFixed(2));
const pct = (v) => (v == null ? "n/a" : (v * 100).toFixed(2) + "%");
const sol = (v) => (v == null ? "n/a" : (+v).toFixed(6).replace(/0+$/, "").replace(/\.$/, "") + " SOL");

/** Numbered facts from a receipt. Input comes from the browser, so only numbers and short known strings are kept. */
export function facts(r) {
  const s = r?.summary || {}, F = [];
  const add = (label, value) => F.push({ id: "F" + (F.length + 1), label, value });
  const d = [1, 7, 30, 90].includes(+r?.days) ? +r.days : null; // the period the receipt was read for
  add(d ? `Swaps found in the last ${d} days` : "Swaps found in this receipt", String(num(s.swaps) ?? "n/a"));
  add("Swaps priced against the market", String(num(s.priced) ?? "n/a"));
  add("Total swapped (market value given)", usd(num(s.volume)));
  add("Price vs market cost (execution)", usd(num(s.execLoss)));
  add("Fees and tips in USD", usd(num(s.fees)));
  add("Total hidden cost", usd(num(s.total)));
  add("Hidden cost as share of volume", pct(num(s.pct)));
  add("Priority fees paid", sol(num(s.sol?.priority)));
  add("Jito tips paid", sol(num(s.sol?.jito)));
  add("Swaps likely sandwiched", `${num(s.sandwiched) ?? 0} of ${num(s.checked) ?? 0} checked`);
  if (s.worst) add("Most expensive swap", `${pct(num(s.worst.lossPct))} (${usd(num(s.worst.lossUsd))})`);
  if (num(s.sandwiched)) add("Lost against the market on sandwiched swaps", usd(num(s.sandLoss)));
  if (s.pace && num(s.pace.perYear) != null) add("Hidden cost per year at this pace", `${usd(num(s.pace.perYear))} (swaps span ${num(s.pace.days)?.toFixed(1)} days)`);
  if (s.today && num(s.today.net) != null) add("Swaps valued at today's prices vs holding what was sold", `${usd(num(s.today.net))} over ${num(s.today.swaps)} swaps`);
  add("Execution score out of 100", String(num(r?.score?.value) ?? "n/a"));
  if (r?.failed) add("Failed transactions", `${num(r.failed.count) ?? 0}, ${sol(num(r.failed.feesSol))} in fees`);
  if (r?.rent) add("Empty token accounts holding rent", `${num(r.rent.count) ?? 0} accounts, ${sol(num(r.rent.sol))}`);
  for (const [d, o] of Object.entries(s.dexes || {}).slice(0, 8)) {
    if (/^[\w .:-]{1,30}$/.test(d) && num(o?.gave)) add(`Route ${d}`, `${num(o.n)} swaps, ${usd(num(o.gave))} swapped, cost ${pct(num(o.loss) / num(o.gave))}`);
  }
  return F;
}

const NUM_RE = /\$?\d[\d,]*(?:\.\d+)?\s?[KMB%]?/g;
const norm = (x) => String(x).replace(/[,\s]/g, "");
/** Every number in the answer must appear in a fact; every line with a number must cite a fact. */
export function grounded(answer, F) {
  const corpus = norm(F.flatMap((f) => [f.label, f.value]).join(" | "));
  const ids = new Set(F.map((f) => f.id)), problems = [];
  for (const line of answer.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const nums = (line.replace(/\[F\d+\]/g, "").match(NUM_RE) || []).map((x) => x.trim()).filter((x) => !/^\d$/.test(x));
    for (const x of nums) if (!corpus.includes(norm(x))) problems.push(`"${x}" is not in the facts`);
    const cites = [...line.matchAll(/\[(F\d+)\]/g)].map((m) => m[1]);
    for (const c of cites) if (!ids.has(c)) problems.push(`unknown citation ${c}`);
    if (nums.length && !cites.length) problems.push(`no citation on: ${line.slice(0, 60)}`);
  }
  return { ok: !problems.length, problems };
}
