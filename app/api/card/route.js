// 1200x630 share card ("Wrapped") of a wallet's receipt. Usable as an <img> anywhere.
import { ImageResponse } from "next/og";
import { receipt } from "../../../lib/receipt.js";
import { limiter, ipOf } from "../../../lib/limit.js";

export const maxDuration = 60;
const allow = limiter({ perHour: 20, perDay: 60, daily: 1500 });
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const usd = (v) => "$" + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export async function GET(req) {
  const q = new URL(req.url).searchParams, w = q.get("wallet") || "";
  const days = [1, 7, 30, 90].includes(+q.get("days")) ? +q.get("days") : 30;
  if (!ADDR.test(w)) return new Response("wallet required", { status: 400 });
  if (allow(ipOf(req))) return new Response("rate limited", { status: 429 });
  const r = await receipt(w, { limit: 30, days });
  if (r.error) return new Response(r.error, { status: 502 });
  const s = r.summary, worst = s.worst;
  const stat = (k, v, c = "#F4F1EA") => (
    <div style={{ display: "flex", flexDirection: "column", padding: "18px 22px", border: "2px solid #2b2b33", borderRadius: 18, flex: 1 }}>
      <div style={{ fontSize: 22, color: "#9a98a6" }}>{k}</div><div style={{ fontSize: 44, color: c, marginTop: 6 }}>{v}</div>
    </div>
  );
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#0E0E12", color: "#F4F1EA", padding: 56, fontFamily: "sans-serif" }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 26, color: "#9a98a6" }}>
        <div>{`SWAP RECEIPT · ${w.slice(0, 4)}…${w.slice(-4)}`}</div><div>{`last ${days} days`}</div>
      </div>
      <div style={{ display: "flex", fontSize: 34, marginTop: 34 }}>{(s.total || 0) < 0 ? "These swaps beat the market price by" : "These swaps quietly cost"}</div>
      <div style={{ display: "flex", alignItems: "baseline", marginTop: 6 }}>
        <div style={{ fontSize: 120, color: (s.total || 0) < 0 ? "#C6F432" : "#FF6B5B" }}>{usd(s.total || 0)}</div>
        <div style={{ fontSize: 40, color: "#9a98a6", marginLeft: 20 }}>{`${((s.pct || 0) * 100).toFixed(2)}% of ${usd(s.volume || 0)}`}</div>
      </div>
      <div style={{ display: "flex", gap: 18, marginTop: 34 }}>
        {stat("Swaps", String(s.priced || 0))}
        {stat("Sandwiched", `${s.sandwiched || 0} of ${s.checked || 0}`, s.sandwiched ? "#FF6B5B" : "#C6F432")}
        {stat("Worst fill", worst ? (worst.lossPct * 100).toFixed(2) + "%" : "–")}
        {stat("Score", `${r.score.value}/100`, "#C6F432")}
      </div>
      <div style={{ display: "flex", marginTop: "auto", fontSize: 24, color: "#9a98a6" }}>receipt.zerobots.network · priced with CoinGecko 1-minute pool candles</div>
    </div>,
    { width: 1200, height: 630, headers: { "cache-control": "public, s-maxage=3600" } },
  );
}
