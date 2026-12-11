"use client";
import { useEffect, useState } from "react";

const usd = (v, d = 2) => (v == null || !Number.isFinite(v) ? "–" : (v < 0 ? "−$" : "$") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }));
const pct = (v, d = 2) => (v == null || !Number.isFinite(v) ? "–" : (v * 100).toFixed(d) + "%");
const num = (v) => (v >= 1000 ? v.toLocaleString("en-US", { maximumFractionDigits: 0 }) : v >= 1 ? v.toFixed(2) : v.toPrecision(3));
const short = (a) => a.slice(0, 4) + "…" + a.slice(-4);
const when = (t) => new Date(t * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
const EX = [["Active trader", "C6CAxTMVfTcSNYQCeus2JN3eM18t35NXBd3zcmybShLx"]];

export default function Home() {
  const [w, setW] = useState(""), [res, setRes] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  async function go(addr) {
    const a = (addr ?? w).trim(); if (!a) return;
    setW(a); setBusy(true); setErr(""); setRes(null);
    history.replaceState(null, "", "?wallet=" + a);
    try {
      const r = await fetch("/api/receipt?wallet=" + encodeURIComponent(a)).then((x) => x.json());
      if (r.error) setErr(r.error); else setRes(r);
    } catch { setErr("Could not reach the server. Try again."); }
    setBusy(false);
  }
  useEffect(() => { const q = new URLSearchParams(location.search).get("wallet"); if (q) go(q); }, []);
  const sym = (m) => res?.tokens?.[m]?.symbol || short(m);

  return (
    <>
      <header className="top">
        <a className="brand" href="/"><i className="mark" aria-hidden /> Swap Receipt <em>by ZeroBots</em></a>
        <nav><a className="ghost btn" href="#how">How it works</a></nav>
      </header>
      <main>
        <section className="hero">
          <h1>What did your swaps <span>really cost?</span></h1>
          <p className="sub">Paste a Solana wallet. For each recent swap you get the price you got against the market price that minute, the fees and tips you paid, and whether a bot sandwiched you. Every number links to its source.</p>
          <form className="ask" onSubmit={(e) => { e.preventDefault(); go(); }}>
            <label htmlFor="w" className="sr">Solana wallet address</label>
            <input id="w" value={w} onChange={(e) => setW(e.target.value)} placeholder="Solana wallet address" autoComplete="off" spellCheck={false} />
            <button disabled={busy}>{busy ? "Reading swaps…" : "Get receipt"}</button>
          </form>
          <p className="ex">Try: {EX.map(([n, a]) => <button key={a} className="chip" type="button" onClick={() => go(a)}>{n}</button>)}</p>
        </section>

        {busy && <p className="loading" role="status">Reading the last 30 days of swaps from Solana, then pricing each one against CoinGecko's 1-minute pool candles… (about 20 s)</p>}
        {err && <p className="err" role="alert">{err}</p>}

        {res && <Receipt r={res} sym={sym} />}

        <section id="how" className="card how">
          <h3>How the numbers are made</h3>
          <p><b>Swaps.</b> We read the wallet's recent transactions from Solana and keep the simple swaps: one token out, one token in. Fees, priority fees and Jito tips come from the transaction itself.</p>
          <p><b>Price vs market.</b> Both sides are priced with the CoinGecko onchain 1-minute candle of each token's main pool, at the swap's minute. Market value given minus market value received is the execution cost: DEX fee, price impact and slippage together. The range shows the best and worst the minute's high and low allow, so you can see how sure the number is.</p>
          <p><b>Sandwiches.</b> We look at CoinGecko's trades in the same pool within one slot of your swap. One wallet trading your direction and the opposite direction around you is the sandwich pattern. It is a strong sign, not proof.</p>
          <p><b>Limits.</b> A negative cost means you filled better than the minute's average. Multi-hop routes, transfers and LP moves are skipped. This is information, not financial advice.</p>
        </section>
      </main>
      <footer className="foot">Data: CoinGecko API (onchain pools, OHLCV, trades) and Solana RPC · <a href="https://github.com/zero-bots/swap-receipt">Source (MIT)</a> · <a href="https://zerobots.network">ZeroBots</a></footer>
    </>
  );
}

function Receipt({ r, sym }) {
  const s = r.summary;
  if (!r.rows.length) return <p className="err">No simple swaps found in this wallet's last 30 days ({r.scanned} transactions read).</p>;
  return (
    <>
      <section className="grid">
        <div className="card paper">
          <p className="mono dim">SWAP RECEIPT · {short(r.wallet)} · last 30 days</p>
          <div className="big"><span>{s.total < 0 ? "Better than market by" : "Hidden cost"}</span><b>{usd(Math.abs(s.total))}</b><em>{pct(Math.abs(s.pct))} of {usd(s.volume, 0)} swapped</em></div>
          <dl className="lines mono">
            <dt>Price vs market</dt><dd>{usd(s.execLoss)}</dd>
            <dt>Network + priority fees, tips</dt><dd>{usd(s.fees)}</dd>
            <dt>Priority fees (SOL)</dt><dd>{s.sol.priority.toFixed(5)}</dd>
            <dt>Jito tips (SOL)</dt><dd>{s.sol.jito.toFixed(5)}</dd>
            <dt>Likely sandwiched</dt><dd>{s.sandwiched} of {s.checked} checked</dd>
            <dt>Swaps priced</dt><dd>{s.priced} of {s.swaps}</dd>
          </dl>
          <p className="mono dim">Priced with CoinGecko 1-minute pool candles · {new Date(r.at * 1000).toUTCString().slice(5, 22)} UTC</p>
        </div>
        <div className="card">
          <h3>What to change</h3>
          {r.advice.map((a) => <p key={a} className="tip">{a}</p>)}
          <h4>By route</h4>
          <table className="t"><thead><tr><th>DEX</th><th>Swaps</th><th>Swapped</th><th>Cost</th></tr></thead>
            <tbody>{Object.entries(s.dexes).sort((a, b) => b[1].gave - a[1].gave).map(([d, o]) => <tr key={d}><td>{d}</td><td>{o.n}</td><td>{usd(o.gave, 0)}</td><td>{pct(o.loss / o.gave)}</td></tr>)}</tbody></table>
        </div>
      </section>
      <section className="card">
        <h3>Every swap <small>newest first</small></h3>
        <div className="scroll"><table className="t">
          <thead><tr><th>When</th><th>Swap</th><th>Route</th><th>Market value in → out</th><th>Cost</th><th>Range</th><th>Fees</th><th>Bots</th><th>Sources</th></tr></thead>
          <tbody>{r.rows.map((x) => (
            <tr key={x.sig}>
              <td className="nowrap">{when(x.time)}</td>
              <td className="nowrap mono">{num(x.sold.amount)} {sym(x.sold.mint)} → {num(x.bought.amount)} {sym(x.bought.mint)}</td>
              <td>{x.dex.join(" + ") || "–"}</td>
              <td className="mono nowrap">{x.exec ? `${usd(x.exec.gaveUsd)} → ${usd(x.exec.gotUsd)}` : "not priced"}</td>
              <td className={"mono " + (x.exec?.lossPct > 0.02 ? "bad" : "")}>{x.exec ? pct(x.exec.lossPct) : "–"}</td>
              <td className="mono dim nowrap">{x.exec ? `${pct(x.exec.band[0], 1)} … ${pct(x.exec.band[1], 1)}` : ""}</td>
              <td className="mono">{usd(x.feesUsd, 3)}</td>
              <td>{x.sand?.likely ? <span className="pill high" title={"Wallet " + x.sand.attacker}>sandwiched</span> : x.sand?.checked ? <span className="pill ok">clean</span> : <span className="dim">–</span>}</td>
              <td className="nowrap"><a href={x.sources.tx} target="_blank" rel="noreferrer">tx</a>{x.sources.candle && <> · <a href={x.sources.candle} target="_blank" rel="noreferrer">candle</a></>}{x.sources.trades && <> · <a href={x.sources.trades} target="_blank" rel="noreferrer">pool</a></>}</td>
            </tr>))}</tbody>
        </table></div>
      </section>
    </>
  );
}
