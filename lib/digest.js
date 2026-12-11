// One wallet's short Telegram summary, built from the same receipt the site shows.
const usd = (v) => (v < 0 ? "-$" : "$") + Math.abs(v).toFixed(2);
const pct = (v) => (v * 100).toFixed(2) + "%";
const short = (a) => a.slice(0, 4) + "…" + a.slice(-4);
export function digest(r, days) {
  const s = r.summary, link = `https://receipt.zerobots.network/?wallet=${r.wallet}`;
  if (!s.priced) return `<b>${short(r.wallet)}</b>: no priced swaps in the last ${days === 1 ? "24 hours" : days + " days"}.`;
  const L = [`<b>${short(r.wallet)}</b> · last ${days === 1 ? "24 hours" : days + " days"}`,
    `${s.priced} swaps, ${usd(s.volume)} swapped`,
    `Hidden cost: <b>${usd(s.total)}</b> (${pct(s.pct || 0)})`,
    `Likely sandwiched: ${s.sandwiched} of ${s.checked} checked${s.sandwiched ? " ⚠️" : ""}`];
  if (s.backruns) L.push(`Possible back-runs: ${s.backruns}`);
  L.push(`Score ${r.score.value}/100 · <a href="${link}">full receipt</a>`);
  return L.join("\n");
}
