// Telegram messages for the bot, built only from the receipt's own numbers. HTML parse mode.
export const SITE = "https://receipt.zerobots.network";
export const SAMPLE = "C6CAxTMVfTcSNYQCeus2JN3eM18t35NXBd3zcmybShLx";
const usd = (v) => (v < 0 ? "-$" : "$") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (v) => (v * 100).toFixed(2) + "%";
const sol = (v) => (+v).toFixed(6).replace(/0+$/, "").replace(/\.$/, "") + " SOL";
export const short = (a) => a.slice(0, 4) + "…" + a.slice(-4);
const period = (d) => (d === 1 ? "last 24h" : `last ${d} days`);
const grade = (v) => (v >= 90 ? "Excellent" : v >= 75 ? "Good" : v >= 60 ? "Fair" : "Poor");
const link = (w, d) => `${SITE}/?wallet=${w}${d && d !== 30 ? "&days=" + d : ""}`;

export const HELP = [
  "🧾 <b>ZeroBots Swap Receipt</b>",
  "What did your Solana swaps really cost? Price vs market, fees, tips and sandwich attacks.",
  "",
  "<b>Commands</b>",
  "/check <code>wallet</code> · last 24h now",
  "/watch <code>wallet</code> · daily report + sandwich alerts (up to 3 wallets)",
  "/list · your watched wallets",
  "/unwatch <code>wallet</code> · stop a daily report",
  "/webhook <code>https://…</code> · also POST sandwich alerts to your URL",
  "/help · this message",
  "",
  `Example: /check <code>${SAMPLE}</code>`,
  "",
  "🔒 Read-only: never asks for keys, seed phrases or signatures.",
].join("\n");
export const helpButtons = [[{ text: "▶️ Try sample wallet", callback_data: "check:" + SAMPLE }, { text: "🌐 Open web app", url: SITE }]];

/** { text, buttons } for one wallet's receipt. prev: yesterday's hidden cost for daily reports. */
export function digest(r, days, { prev = null, daily = false } = {}) {
  const s = r.summary, w = r.wallet;
  const head = `🧾 <b>Swap receipt</b> · <code>${short(w)}</code> · ${period(days)}`;
  const share = `https://t.me/share/url?url=${encodeURIComponent(link(w))}&text=${encodeURIComponent("What did these Solana swaps really cost?")}`;
  if (!s?.priced) {
    return { text: [head, "", `No swaps found in the ${period(days)}.`, "Try a longer period on the web app."].join("\n"),
      buttons: [[{ text: "📄 Last 7 days", url: link(w, 7) }, { text: "📄 Last 30 days", url: link(w, 30) }]] };
  }
  const L = [head, "", "📊 <b>Activity</b>", `Swaps: <code>${s.priced}</code>`, `Volume: <code>${usd(s.volume)}</code>`, "",
    "💸 <b>Hidden cost</b>", `Total: <b><code>${usd(s.total)}</code></b> (<code>${pct(s.pct || 0)}</code>)`,
    `· Price vs market: <code>${usd(s.execLoss)}</code>`, `· Fees and tips: <code>${usd(s.fees)}</code>`];
  if (s.sol?.priority || s.sol?.jito) L.push(`· Priority <code>${sol(s.sol.priority || 0)}</code>, Jito <code>${sol(s.sol.jito || 0)}</code>`);
  if (daily && prev != null) { const d = s.total - prev; L.push(`${d > 0 ? "🔺" : d < 0 ? "🔻" : "▪️"} <code>${usd(Math.abs(d))}</code> ${d > 0 ? "more" : d < 0 ? "less" : "same"} than the previous report`); }
  L.push("", "🥪 <b>Sandwich check</b>");
  if (!s.checked) L.push("No swaps eligible for the check (pool trades not found).");
  else if (!s.sandwiched) L.push(`✅ None of <code>${s.checked}</code> checked swaps sandwiched`);
  else {
    const lost = (r.rows || []).filter((x) => x.sand?.likely && Number.isFinite(x.exec?.lossUsd)).reduce((a, x) => a + x.exec.lossUsd, 0);
    L.push(`⚠️ <code>${s.sandwiched}</code> of <code>${s.checked}</code> swaps sandwiched${lost ? `, execution cost <code>${usd(lost)}</code>` : ""}`);
  }
  if (s.backruns) L.push(`Possible back-runs: <code>${s.backruns}</code>`);
  L.push("", `⭐ <b>Execution score</b> <code>${r.score.value}/100</code> · ${grade(r.score.value)}`);
  if (s.worst) L.push(`Worst swap: <code>${pct(s.worst.lossPct)}</code> (<code>${usd(s.worst.lossUsd)}</code>)`);
  const b2 = [{ text: "📄 Full receipt", url: link(w, days === 1 ? 7 : days) }];
  if (!daily) b2.push({ text: "🔔 Watch daily", callback_data: "watch:" + w });
  b2.push({ text: "↗ Share", url: share });
  return { text: L.join("\n"), buttons: [b2] };
}
