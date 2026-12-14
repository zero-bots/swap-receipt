"use client";
import { useEffect, useState } from "react";

const usd = (v, d = 2) => (v == null || !Number.isFinite(v) ? "–" : (v < 0 ? "−$" : "$") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }));
const pct = (v, d = 2) => (v == null || !Number.isFinite(v) ? "–" : (v < 0 ? "−" : "") + Math.abs(v * 100).toFixed(d) + "%");
const num = (v) => (v >= 1000 ? v.toLocaleString("en-US", { maximumFractionDigits: 0 }) : v >= 1 ? v.toLocaleString("en-US", { maximumFractionDigits: 2 }) : v.toPrecision(3));
const sol = (v) => (v ? v.toFixed(6).replace(/0+$/, "").replace(/\.$/, "") + " SOL" : "0");
const short = (a) => a.slice(0, 4) + "…" + a.slice(-4);
const when = (t) => new Date(t * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
// Sandwiched swap: a real $26k WIF sell on 14 Dec 2026 where one wallet sold WIF in the same slot and bought back in the next.
const EX = [["Sandwiched swap", "3NLH2CStq9s5yrGpsky2dy8zDAadAkCSPjfPYTixoSNt5gnTTmmR2SdSpmBRjh2krtCdvz5Mg8eQZMC2YgSgqdF1"], ["Active trader", "C6CAxTMVfTcSNYQCeus2JN3eM18t35NXBd3zcmybShLx"]];
const Sun = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>;
const Moon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>;

export default function Home() {
  const [w, setW] = useState(""), [res, setRes] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const [theme, setTheme] = useState("dark"), [days, setDays] = useState(30);
  async function go(addr, d = days) {
    const a = (addr ?? w).trim(); if (!a) return;
    setW(a); setBusy(true); setErr(""); setRes(null);
    const isTx = a.length > 60 && !a.includes(","); // signatures are 87-88 chars, addresses 32-44; commas = several wallets
    history.replaceState(null, "", isTx ? "?tx=" + a : "?wallet=" + a + (d !== 30 ? "&days=" + d : ""));
    try {
      const r = await fetch(isTx ? "/api/receipt?tx=" + encodeURIComponent(a) : "/api/receipt?wallet=" + encodeURIComponent(a) + "&days=" + d).then((x) => x.json());
      if (r.error) setErr(r.error); else setRes(r);
    } catch { setErr("Could not reach the server. Try again."); }
    setBusy(false);
  }
  useEffect(() => {
    setTheme(document.documentElement.dataset.theme || "dark");
    const P = new URLSearchParams(location.search), d = [7, 30, 90].includes(+P.get("days")) ? +P.get("days") : 30;
    setDays(d); const q = P.get("tx") || P.get("wallet"); if (q) go(q, d);
  }, []);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
    const scan = () => document.querySelectorAll(".rv:not(.in)").forEach((el) => io.observe(el));
    scan(); const mo = new MutationObserver(scan); mo.observe(document.querySelector("main"), { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); };
  }, []);
  const toggle = () => { const t = theme === "dark" ? "light" : "dark"; setTheme(t); document.documentElement.dataset.theme = t; try { localStorage.setItem("sr.theme", t); } catch {} };
  // Read-only: Phantom only shares the public address; nothing is ever signed here.
  async function connect() {
    const p = window.phantom?.solana || window.solana;
    if (!p) { window.open("https://phantom.app/ul/browse/" + encodeURIComponent(location.href), "_blank"); return; }
    try { const r = await p.connect(); go(r.publicKey.toString()); } catch {}
  }

  return (
    <>
      <header className="top">
        <a className="brand" href="/"><i className="mark" aria-hidden /> Swap Receipt <em>by ZeroBots</em></a>
        <nav>
          <a className="ghost btn navlink" href="#before">Before you swap</a>
          <a className="ghost btn navlink" href="#bots">Bot watch</a>
          <a className="ghost btn navlink" href="#how">How it works</a>
          <button className="ghost icon" onClick={toggle} aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}>{theme === "dark" ? <Sun /> : <Moon />}</button>
          <button className="ghost" onClick={connect} title="Read-only: shares your public address. Never asks you to sign.">Use my wallet</button>
        </nav>
      </header>

      <main>
        <section className="hero">
          <p className="eyebrow">CoinGecko API × Solana</p>
          <h1>What did your swaps <span>really cost?</span></h1>
          <p className="sub">Paste a Solana wallet. Every swap from the last {days} days gets a receipt: the price you got against the market that minute, the fees and tips you paid, and whether a bot sandwiched you.</p>
          <form className="ask" onSubmit={(e) => { e.preventDefault(); go(); }}>
            <label htmlFor="w" className="sr">Solana wallet address or swap transaction</label>
            <input id="w" value={w} onChange={(e) => setW(e.target.value)} placeholder="Wallet, up to 5 wallets (a, b, …) or a swap transaction" autoComplete="off" spellCheck={false} />
            <button disabled={busy}>{busy ? "Reading…" : "Get receipt"}</button>
          </form>
          <p className="ex"><span className="grp" role="radiogroup" aria-label="Period">Period {[7, 30, 90].map((d) => <button key={d} type="button" role="radio" aria-checked={days === d} className={"chip" + (days === d ? " on" : "")} onClick={() => { setDays(d); if (w.trim()) go(w, d); }}>{d} days</button>)}</span>
            <span className="sep" aria-hidden /><span className="grp">Try {EX.map(([n, a]) => <button key={a} className="chip" type="button" onClick={() => go(a)}>{n}</button>)}</span></p>
          <ul className="trio">
            <li><b>Price vs market</b><span>Your fill against CoinGecko's 1-minute pool candle</span></li>
            <li><b>Fees and tips</b><span>Network fee, priority fee and Jito tip, from the transaction</span></li>
            <li><b>Sandwich check</b><span>Same-slot trades in the pool, from CoinGecko trade data</span></li>
          </ul>
        </section>

        {busy && <div className="card loading" role="status">Reading the swaps from Solana and pricing each one against CoinGecko's 1-minute candles. About 20 seconds.</div>}
        {err && <p className="err" role="alert">{err}</p>}
        {res && <Receipt r={res} />}

        <header className="sec rv" id="before-head">
          <p className="eyebrow">Before you swap</p>
          <h2>Check a token <span>before you trade it</span></h2>
          <p className="lead">What similar trades just paid in its pools, recent sandwiches, a slippage limit and the calmest hour.</p>
        </header>
        <BeforeSwap />

        <header className="sec rv" id="bots">
          <p className="eyebrow">Bot watch</p>
          <h2>Where the bots are <span>right now</span></h2>
          <p className="lead">Trending Solana pools ranked by bot-like trading, and the sandwich bots this site has caught.</p>
        </header>
        <div className="duo">
          <BotPools />
          <Bots />
        </div>

        <section id="how" className="how rv">
          <p className="eyebrow">Method</p>
          <h2>How the numbers <span>are made</span></h2>
          <p className="lead">Three public sources, no guesswork. Every number on a receipt links back to where it came from.</p>
          <div className="steps">
            <div className="card step"><i>1</i><b>Find the swaps</b><p>We read the wallet's transactions for the period you pick (7, 30 or 90 days, up to the latest 100) from Solana and keep the simple swaps: one token out, one token in.</p><small>Network fee, priority fee and Jito tip come straight from the transaction.</small><span className="src">Solana RPC</span></div>
            <div className="card step"><i>2</i><b>Price vs market</b><p>Both sides are priced with the CoinGecko 1-minute candle of each token's main pool at the swap's minute. Value given minus value received is your execution cost.</p><small>That covers the DEX fee, price impact and slippage. The range uses the minute's high and low.</small><span className="src">CoinGecko OHLCV</span></div>
            <div className="card step"><i>3</i><b>Sandwich check</b><p>We read the pool's trades within one slot of your swap. One wallet trading your way before you and the other way after you is the sandwich pattern.</p><small>A strong sign, not proof.</small><span className="src">CoinGecko pool trades</span></div>
          </div>
          <p className="note">A negative cost means you filled better than the minute's average. Transfers and LP moves are skipped. Information, not financial advice.</p>
        </section>
      </main>
      <TgFab />
      <footer>
        <a className="brand" href="/"><i className="mark" aria-hidden /> Swap Receipt</a>
        <nav><a href="/docs">API</a><a href="https://t.me/ZeroBotsReceiptBot">Telegram bot</a><a href="https://github.com/zero-bots/swap-receipt">Source (MIT)</a><a href="https://zerobots.network">ZeroBots</a></nav>
        <p>Data: <a href="https://www.coingecko.com/en/api">CoinGecko API</a> (onchain pools, 1-minute OHLCV, trades) and Solana RPC. Information, not financial advice.</p>
      </footer>
    </>
  );
}

function Tok({ m, t }) {
  const x = t[m];
  return <span className="tok">{x?.image ? <img src={x.image} alt="" width="18" height="18" /> : <i aria-hidden />}{x?.symbol || short(m)}</span>;
}

function Receipt({ r }) {
  const [tab, setTab] = useState("swaps"), [shown, setShown] = useState(12);
  const s = r.summary, t = r.tokens || {};
  if (!r.rows.length) return <p className="err">No simple swaps in this wallet's last {r.days || 30} days ({r.scanned} transactions read).</p>;
  const better = s.total < 0;
  const parts = [["Price vs market", Math.max(s.execLoss, 0), "lime"], ["Fees and tips", s.fees, "amber"]];
  const sumParts = parts.reduce((a, p) => a + p[1], 0) || 1;
  return (
    <div className="result">
      <section className="grid">
        <div className="card paper">
          <p className="mono dim small">SWAP RECEIPT · {r.wallets ? `${r.wallets.length} WALLETS` : short(r.wallet)} · {r.tx ? "ONE SWAP" : `LAST ${r.days || 30} DAYS`}</p>
          <div className="big">
            <span>{better ? "Better than market by" : "Hidden cost"}</span>
            <b>{usd(Math.abs(s.total))}</b>
            <em>{pct(Math.abs(s.pct))} of {usd(s.volume, 0)} swapped in {s.priced} swap{s.priced === 1 ? "" : "s"}</em>
          </div>
          <p className="cov mono small"><b>{s.priced} of {s.swaps}</b> swap{s.swaps === 1 ? "" : "s"} priced · sandwich check ran on <b>{s.checked} of {s.swaps}</b>{!r.tx && r.scanned ? ` · ${r.scanned} transactions read` : ""}{s.checked < s.swaps && <span className="dim" title="A swap is checked when it shows up in the trades of its token's main CoinGecko pool. The rest were routed through other pools."> (the rest used other pools)</span>}</p>
          {!better && <div className="bar" aria-hidden>{parts.map(([n, v, c]) => <span key={n} className={c} style={{ width: (v / sumParts) * 100 + "%" }} />)}</div>}
          <dl className="lines mono">
            <div><dt><i className="dot lime" />Price vs market</dt><dd>{usd(s.execLoss)}</dd></div>
            <div><dt><i className="dot amber" />Fees and tips</dt><dd>{usd(s.fees)}</dd></div>
            <div><dt>Priority fees</dt><dd>{sol(s.sol.priority)}</dd></div>
            <div><dt>Jito tips</dt><dd>{sol(s.sol.jito)}</dd></div>
            <div><dt>Likely sandwiched</dt><dd className={s.sandwiched ? "bad" : ""}>{s.sandwiched} of {s.checked} checked</dd></div>
            {s.backruns > 0 && <div><dt>Possible back-runs</dt><dd>{s.backruns}</dd></div>}
            {s.mevPools > 0 && <div><dt>Swaps in bot-heavy pools</dt><dd>{s.mevPools}</dd></div>}
            {s.sandwiched > 0 && <div><dt>Lost on sandwiched swaps</dt><dd className="bad">{usd(s.sandLoss)}</dd></div>}
            {r.failed && !r.tx && <div><dt>Failed transactions</dt><dd>{r.failed.count} · {sol(r.failed.feesSol)} wasted</dd></div>}
          </dl>
          {s.pace && !r.tx && s.total > 0 && <p className="pace">At this pace: <b className="mono">{usd(s.pace.perYear, 0)}</b> a year in hidden cost <small className="dim">(these swaps span {s.pace.days.toFixed(1)} days)</small></p>}
          {s.today && <p className="pace">Valued at today's prices, these swaps are <b className={"mono " + (s.today.net < 0 ? "bad" : "")}>{s.today.net < 0 ? "down" : "up"} {usd(Math.abs(s.today.net))}</b> <small className="dim">against holding what you sold ({s.today.swaps} swaps, CoinGecko price now)</small></p>}
          <Share r={r} />
          <p className="mono dim small">Up to the latest 100 transactions · priced with CoinGecko 1-minute pool candles · <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">Data provided by CoinGecko</a> · {new Date(r.at * 1000).toUTCString().slice(5, 22)} UTC</p>
        </div>
        <div className="col">
        <div className="card">
          <div className="scorebox">
            <Ring v={r.score.value} />
            <div><h3>Execution score</h3><ul className="why">{r.score.why.length ? r.score.why.map(([d, t]) => <li key={t}><b>{d}</b>{t}</li>) : <li><b>0</b>Nothing cost points</li>}</ul></div>
          </div>
          {r.rent?.count > 0 && <p className="tip rent"><b>{sol(r.rent.sol)}</b> is locked in {r.rent.count} empty token account{r.rent.count > 1 ? "s" : ""}. Closing them (in Phantom, Solflare or sol-incinerator) gives it back.</p>}
          <h3>What to change</h3>
          {r.advice.map((a) => <p key={a} className="tip">{a}</p>)}
          {s.worst && <><h4>Most expensive swap</h4><p className="worst"><b className="mono">{pct(s.worst.lossPct)}</b> <span className="dim">({usd(s.worst.lossUsd)})</span> <a href={"#" + s.worst.sig.slice(0, 12)} onClick={() => setTab("swaps")}>see it</a></p></>}
        </div>
        {!r.tx && !r.wallets && <Compare r={r} />}
        </div>
      </section>

      {r.perWallet && <section className="card"><h3>By wallet <small>same period, same method</small></h3><div className="scroll"><table className="nw"><thead><tr><th>Wallet</th><th className="r">Swaps</th><th className="r">Swapped</th><th className="r">Hidden cost</th><th className="r">Score</th></tr></thead>
        <tbody>{r.perWallet.map((x) => <tr key={x.wallet}><td><a className="mono" href={"/?wallet=" + x.wallet}>{short(x.wallet)}</a></td><td className="r mono">{x.swaps}</td><td className="r mono">{usd(x.volume, 0)}</td><td className="r mono">{usd(x.total)} · {pct(x.pct)}</td><td className="r mono">{x.score}</td></tr>)}</tbody></table></div></section>}
      <div className="tabs" role="tablist">
        {[["swaps", `Swaps (${r.rows.length})`], ["patterns", "Patterns"], ["insights", "Insights"], ["routes", "By route"], ["ask", "Ask AI"]].map(([k, n]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{n}</button>)}
      </div>

      {tab === "swaps" && <>
        <section className="swaps">{r.rows.slice(0, shown).map((x) => <Swap key={x.sig} x={x} t={t} />)}</section>
        <p className="more">{shown < r.rows.length && <button className="ghost" onClick={() => setShown(shown + 12)}>Show more swaps</button>}<button className="ghost" onClick={() => csv(r)}>Download CSV</button></p>
      </>}
      {tab === "patterns" && <Patterns s={s} />}
      {tab === "insights" && s.insights && <Insights i={s.insights} t={r.tokens} />}
      {tab === "ask" && <Ask r={r} />}
      {tab === "routes" && (
        <section className="card">
          <h3>By route <small>a swap routed through two DEXes counts for both</small></h3>
          <div className="scroll"><table className="nw">
            <thead><tr><th>DEX</th><th className="r">Swaps</th><th className="r">Swapped</th><th className="r">Cost</th></tr></thead>
            <tbody>{Object.entries(s.dexes).sort((a, b) => b[1].gave - a[1].gave).map(([d, o]) => <tr key={d}><td>{d}</td><td className="r mono">{o.n}</td><td className="r mono">{usd(o.gave, 0)}</td><td className="r mono">{pct(o.loss / o.gave)}</td></tr>)}</tbody>
          </table></div>
        </section>
      )}
    </div>
  );
}

// Answers only from this receipt's numbers; the server rejects any figure that is not in its facts.
function Ask({ r }) {
  const [q, setQ] = useState(""), [a, setA] = useState(null), [busy, setBusy] = useState(false);
  const go = async (e) => {
    e?.preventDefault(); if (!q.trim()) return;
    setBusy(true); setA(null);
    const { rows, ...lite } = r;
    const x = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question: q, receipt: lite }) }).then((y) => y.json()).catch(() => ({ error: "Network error." }));
    setA(x); setBusy(false);
  };
  const cite = (text) => text.split(/(\[F\d+\])/).map((p, i) => {
    const f = /^\[(F\d+)\]$/.test(p) && a.facts?.find((z) => "[" + z.id + "]" === p);
    return f ? <sup key={i} className="cite" title={f.label + ": " + f.value}>{f.id}</sup> : p;
  });
  return (
    <section className="card">
      <h3>Ask AI <small>answers only from this receipt; every number is checked</small></h3>
      <form className="ask small" onSubmit={go}>
        <label htmlFor="askq" className="sr">Question about this receipt</label>
        <input id="askq" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Why is my hidden cost so high?" maxLength={300} />
        <button disabled={busy}>{busy ? "…" : "Ask"}</button>
      </form>
      <p className="ex">{["Where did I lose the most?", "Am I overpaying priority fees?", "Was I sandwiched?"].map((x) => <button key={x} className="chip" onClick={() => setQ(x)}>{x}</button>)}</p>
      {a && <div className="tip">{a.error ? a.error : cite(a.answer)}</div>}
      {a?.facts && <details className="small dim"><summary>Facts the AI could use</summary><ul>{a.facts.map((f) => <li key={f.id}><b>{f.id}</b> {f.label}: {f.value}</li>)}</ul></details>}
    </section>
  );
}

// Telegram link appears only when the bot is set up on the server.
function Watch({ w }) {
  const [u, setU] = useState(null);
  useEffect(() => { fetch("/api/tg").then((x) => x.json()).then((x) => setU(x.username)).catch(() => {}); }, []);
  return u ? <a className="ghost btn" href={`https://t.me/${u}?start=${w}`} target="_blank" rel="noreferrer">Daily alerts on Telegram</a> : null;
}

const TgIcon = () => <svg width="30" height="30" viewBox="0 0 24 24" aria-hidden><path fill="#fff" d="M20.7 4.6 17.8 18.6c-.2 1-.8 1.2-1.6.8l-4.4-3.3-2.1 2c-.2.2-.4.4-.9.4l.3-4.5 8.2-7.4c.4-.3-.1-.5-.6-.2L6.6 12.8l-4.3-1.4c-.9-.3-.9-.9.2-1.4L19.4 3.4c.8-.3 1.5.2 1.3 1.2z" /></svg>;

// Floating Telegram button: app-icon style, an iMessage-like tip after ~2 s (typing dots first), a few gentle pulses.
// The tip's dismissal is remembered; motion stops on click/close and respects prefers-reduced-motion (CSS).
function TgFab() {
  const [tip, setTip] = useState(0), [calm, setCalm] = useState(false); // tip: 0 hidden, 1 typing, 2 text
  useEffect(() => {
    let seen = false; try { seen = !!localStorage.getItem("sr.tgtip"); } catch {}
    if (seen) return;
    const a = setTimeout(() => setTip(1), 2000), b = setTimeout(() => setTip(2), 3200);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, []);
  const close = () => { setTip(0); setCalm(true); try { localStorage.setItem("sr.tgtip", "1"); } catch {} };
  return (
    <div className="tgfab no-print">
      {tip > 0 && <div className="tgtip" role="status">
        {tip === 1 ? <span className="dots" aria-label="typing"><i /><i /><i /></span>
          : <a href="https://t.me/ZeroBotsReceiptBot" target="_blank" rel="noreferrer" onClick={close}>🔔 Get daily swap-cost and sandwich alerts on Telegram</a>}
        <button aria-label="Close" onClick={close}>×</button></div>}
      <a className={"tgbtn" + (calm ? " calm" : "")} href="https://t.me/ZeroBotsReceiptBot" target="_blank" rel="noreferrer" onClick={close} aria-label="Open the Swap Receipt bot on Telegram"><TgIcon /></a>
    </div>
  );
}

const TOKS = [["BONK", "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"], ["JUP", "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN"], ["WIF", "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm"]];
// Before you swap: what similar fills in this token's top pools paid, sandwiches among recent trades, and a slippage limit.
function BeforeSwap() {
  const [t, setT] = useState(""), [amt, setAmt] = useState("500"), [side, setSide] = useState("buy"), [o, setO] = useState(null), [busy, setBusy] = useState(false);
  const go = async (e, tok) => {
    e?.preventDefault(); const m = (tok ?? t).trim(); if (!m) return;
    setT(m); setBusy(true); setO(null);
    setO(await fetch(`/api/pretrade?token=${encodeURIComponent(m)}&usd=${encodeURIComponent(amt)}&side=${side}`).then((x) => x.json()).catch(() => ({ error: "Network error." })));
    setBusy(false);
  };
  const pools = o?.pools?.filter((p) => p.a) || [];
  return (
    <section id="before" className="card before no-print rv">
      <h3>Token check <small>paste a mint, pick a size, see what it really costs</small></h3>
      <form className="ask small pre" onSubmit={go}>
        <label htmlFor="tok" className="sr">Token address</label>
        <input id="tok" value={t} onChange={(e) => setT(e.target.value)} placeholder="Token address (mint)" autoComplete="off" spellCheck={false} />
        <label htmlFor="amt" className="sr">Amount in USD</label>
        <input id="amt" className="amt" inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value.replace(/[^\d.]/g, ""))} aria-label="Amount in USD" />
        <select value={side} onChange={(e) => setSide(e.target.value)} aria-label="Buy or sell"><option value="buy">Buy</option><option value="sell">Sell</option></select>
        <button disabled={busy}>{busy ? "Checking…" : "Check"}</button>
      </form>
      <p className="ex">Try {TOKS.map(([n, m]) => <button key={m} className="chip" type="button" onClick={() => go(null, m)}>{n}</button>)}</p>
      {o?.error && <p className="err">{o.error}</p>}
      {o?.light && <div className={"light " + o.light.color}><b>{o.token?.symbol || "Token"}: {{ green: "no red flags found", amber: "be careful", red: "high risk" }[o.light.color]}</b>
        {o.light.reasons.length > 0 && <ul>{o.light.reasons.map((x) => <li key={x}>{x}</li>)}</ul>}
        <small className="dim">From CoinGecko token info: mint authority {o.token?.mint_authority ?? "?"}, freeze authority {o.token?.freeze_authority ?? "?"}{o.token?.holders ? `, ${o.token.holders.toLocaleString("en-US")} holders` : ""}{o.token?.top10 ? `, top 10 own ${o.token.top10.toFixed(0)}%` : ""}. A checklist, not a verdict.</small></div>}
      {pools.length > 0 && <div className="scroll"><table className="nw"><thead><tr><th>Pool</th><th className="r">Slippage limit</th><th className="r">Typical cost</th><th className="r">Sandwiched</th><th className="r">Bad fills (90th pct)</th><th className="r">Price vs other pools</th><th className="r">Liquidity</th></tr></thead>
        <tbody>{pools.map((p) => <tr key={p.address} className={p.address === o.best ? "best" : ""}>
          <td><a href={p.page} target="_blank" rel="noreferrer">{p.name}</a> <small className="dim">{p.dex}</small>{p.address === o.best && <span className="pill ok">lowest cost</span>}</td>
          <td className="r mono"><b>{p.slip == null ? "–" : pct(p.slip, 1)}</b></td><td className="r mono">{pct(p.a.medianCost)}</td>
          <td className="r mono">{p.a.sandwiched} of {p.a.trades}</td><td className="r mono">{pct(p.a.p90Cost)}</td><td className="r mono">{p.dev == null ? "–" : (p.dev > 0 ? "+" : "") + pct(p.dev)}</td><td className="r mono">{usd(p.liq, 0)}</td></tr>)}</tbody></table></div>}
      {pools.some((p) => p.a.cases.length) && <div className="cases"><b>Recent trades that look sandwiched</b>{pools.flatMap((p) => p.a.cases.map((c) => <p key={c.tx} className="mono small"><a href={"https://solscan.io/tx/" + c.tx} target="_blank" rel="noreferrer">{c.kind} {usd(c.usd)}</a> in {p.name} · bot <a href={"https://solscan.io/account/" + c.bot} target="_blank" rel="noreferrer">{short(c.bot)}</a> bought and sold around it · <a href={"/?tx=" + c.tx}>receipt</a></p>))}</div>}
      {o?.split && <div className="split"><b>One order or five?</b> <span className="dim small">Jupiter quotes, now</span>
        <p className="mono small">1 × {usd(o.usd, 0)} → {num(o.split.one.out)} {o.split.outSymbol || o.token?.symbol} · price impact {pct(o.split.one.impact)}{o.split.one.route.length ? ` · via ${o.split.one.route.slice(0, 3).join(", ")}` : ""}</p>
        <p className="mono small">5 × {usd(o.usd / 5, 0)} → {num(o.split.five.out)} {o.split.outSymbol || o.token?.symbol} · price impact {pct(o.split.five.impact)} each</p>
        <p className="small">{o.split.gainUsd != null && Math.abs(o.split.gainUsd) >= 0.01 ? (o.split.gainUsd > 0 ? <>Splitting would get about <b>{usd(o.split.gainUsd)}</b> more, before 4 extra network fees and price moves between swaps.</> : <>One order gets about {usd(-o.split.gainUsd)} more. No need to split.</>) : "Splitting makes no real difference at this size."}</p></div>}
      {o?.hours?.best != null && <div className="hours"><b>Calmest hour to trade</b> <span className="dim small">price swing inside each hour, {o.hours.pool}, last {o.hours.days} days (a proxy for slippage risk)</span>
        <div className="hbar" aria-hidden>{o.hours.rows.map((r) => { const mx = Math.max(...o.hours.rows.map((x) => x.swing || 0)) || 1; return <i key={r.h} title={`${r.h}:00 UTC · median swing ${pct(r.swing)}`} className={r.h === o.hours.best ? "best" : r.h === o.hours.worst ? "worst" : ""} style={{ height: 6 + 44 * ((r.swing || 0) / mx) + "px" }} />; })}</div>
        <p className="small">Calmest: <b>{o.hours.best}:00–{(o.hours.best + 1) % 24}:00 UTC</b> · most volatile: {o.hours.worst}:00 UTC · <a href={o.hours.source} target="_blank" rel="noreferrer">hourly candles</a></p></div>}
      {pools.length > 0 && <ul className="tips">{[...new Set(pools.flatMap((p) => p.tips))].map((x) => <li key={x}>{x}</li>)}</ul>}
      {pools.length > 0 && <p className="mono dim small">Cost of a fill = its price per token against the other fills in the same minute, from each pool's last {pools[0].a.trades} trades (about {pools[0].a.spanMin} min). Based on {pools.map((p) => p.a.similar).join(" / ")} {side} fills{pools.every((p) => p.a.sizeMatched) ? " near your size" : ""}. <a href={pools[0].source} target="_blank" rel="noreferrer">Trades source</a> · Data provided by CoinGecko · Not financial advice.</p>}
      {o && !o.error && !pools.length && <p className="meta">No recent trades found in this token's pools.</p>}
    </section>
  );
}

function BotPools() {
  const [d, setD] = useState(null), [all, setAll] = useState(false);
  useEffect(() => { fetch("/api/pools").then((x) => x.json()).then(setD).catch(() => {}); }, []);
  if (!d?.pools?.length) return null;
  const list = all ? d.pools : d.pools.slice(0, 8);
  return (
    <section className="card bots no-print rv">
      <h3>Most bot-heavy trending pools <small>CoinGecko trending pools on Solana, last 300 trades each · {new Date(d.at * 1000).toUTCString().slice(17, 22)} UTC</small></h3>
      <div className="scroll"><table className="nw"><thead><tr><th>Pool</th><th className="r">Bot-like trades</th><th className="r">Look sandwiched</th><th className="r">Liquidity</th><th></th></tr></thead>
        <tbody>{list.map((p) => <tr key={p.address}><td><a href={p.page} target="_blank" rel="noreferrer">{p.name}</a> <small className="dim">{p.dex}</small></td><td className="r mono">{pct(p.botShare, 0)}</td><td className="r mono">{p.sandwiched} of {p.trades}</td><td className="r mono">{usd(p.liq, 0)}</td><td><a className="src" href={p.source} target="_blank" rel="noreferrer">trades ↗</a></td></tr>)}</tbody></table></div>
      {d.pools.length > 8 && <button className="ghost small" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${d.pools.length}`}</button>}
      <p className="meta">Bot-like = trades by wallets that bought and sold within one slot (a proxy for MEV bots). Look sandwiched = a trade with the same wallet buying and selling around it within one slot. Data provided by CoinGecko.</p>
    </section>
  );
}

function Bots() {
  const [b, setB] = useState(null);
  useEffect(() => { fetch("/api/bots").then((x) => x.json()).then((x) => setB(x.bots)).catch(() => {}); }, []);
  if (!b?.length) return null; // hidden until a receipt has caught a sandwich
  return (
    <section className="card bots rv">
      <h3>Sandwich bots seen by Swap Receipt <small>from receipts people ran here; grows over time</small></h3>
      {b.length ? <div className="scroll"><table className="nw"><thead><tr><th>Bot wallet</th><th className="r">Victims seen</th><th className="r">Victims' execution cost</th></tr></thead>
        <tbody>{b.map((x) => <tr key={x.wallet}><td><a className="mono" href={"https://solscan.io/account/" + x.wallet} target="_blank" rel="noreferrer">{short(x.wallet)}</a></td><td className="r mono">{x.count}</td><td className="r mono">{usd(x.victimCostUsd)}</td></tr>)}</tbody></table></div>
        : <p className="meta">No sandwiches caught yet. Each receipt that finds one adds the bot here, counted once per victim swap.</p>}
    </section>
  );
}

function Share({ r }) {
  const [done, setDone] = useState("");
  const s = r.summary, link = `${location.origin}/?wallet=${r.wallet}`;
  const line = s.total < 0 ? `My Solana swaps filled ${usd(-s.total)} better than market over ${s.priced} swaps.` : `My Solana swaps cost ${usd(s.total)} more than market (${pct(s.pct)}) over ${s.priced} swaps.`;
  const copy = async () => { try { await navigator.clipboard.writeText(link); setDone("Link copied"); } catch { setDone(link); } };
  return (
    <p className="share no-print">
      <button className="ghost" onClick={copy}>{done || "Copy link"}</button>
      <a className="ghost btn" href={"https://x.com/intent/post?text=" + encodeURIComponent(line + " Score " + r.score.value + "/100. Check yours:") + "&url=" + encodeURIComponent(link)} target="_blank" rel="noreferrer">Post on X</a>
      <button className="ghost" onClick={() => card(r)}>Download image</button>
      {!r.tx && !r.wallets && <button className="ghost" onClick={async () => { const t = `<img src="${location.origin}/api/card?wallet=${r.wallet}&days=${r.days}" width="600" alt="Swap receipt">`; try { await navigator.clipboard.writeText(t); setDone("Embed code copied"); } catch { setDone(t); } }}>Embed</button>}
      <button className="ghost" onClick={() => print()}>Save as PDF</button>
      <Watch w={r.wallet} />
    </p>
  );
}

// Share image drawn in the browser from the receipt on screen (1200×675, X card size).
function card(r) {
  const s = r.summary, c = document.createElement("canvas"); c.width = 1200; c.height = 675;
  const g = c.getContext("2d"), f = (w, z) => `${w} ${z}px ui-sans-serif, system-ui, sans-serif`;
  g.fillStyle = "#0A0C0F"; g.fillRect(0, 0, 1200, 675);
  g.fillStyle = "#F4F1EA"; g.fillRect(70, 60, 620, 555);
  g.fillStyle = "#555"; g.font = f(600, 18); g.fillText(`SWAP RECEIPT · ${short(r.wallet)} · ${r.tx ? "ONE SWAP" : `LAST ${r.days || 30} DAYS`}`, 105, 110);
  g.fillStyle = "#111"; g.font = f(500, 30); g.fillText(s.total < 0 ? "Better than market by" : "Hidden cost", 105, 175);
  g.font = f(800, 96); g.fillText(usd(Math.abs(s.total)), 105, 275);
  g.fillStyle = "#555"; g.font = f(500, 24); g.fillText(`${pct(Math.abs(s.pct))} of ${usd(s.volume, 0)} in ${s.priced} swaps`, 105, 320);
  const L = [["Price vs market", usd(s.execLoss)], ["Fees and tips", usd(s.fees)], ["Likely sandwiched", `${s.sandwiched} of ${s.checked}`], ["Execution score", `${r.score.value}/100`]];
  g.font = f(500, 24); L.forEach(([a, b], i) => { const y = 395 + i * 48; g.fillStyle = "#333"; g.fillText(a, 105, y); g.textAlign = "right"; g.fillText(b, 655, y); g.textAlign = "left"; g.strokeStyle = "#ccc"; g.setLineDash([4, 6]); g.beginPath(); g.moveTo(105, y + 16); g.lineTo(655, y + 16); g.stroke(); });
  g.setLineDash([]); g.fillStyle = "#C6F432"; g.font = f(800, 54); g.fillText("What did your", 740, 250); g.fillText("swaps really", 740, 315); g.fillText("cost?", 740, 380);
  g.fillStyle = "#9AA3AD"; g.font = f(500, 24); g.fillText("receipt.zerobots.network", 740, 450); g.fillText("Priced with CoinGecko 1-min candles", 740, 490);
  const a = document.createElement("a"); a.href = c.toDataURL("image/png"); a.download = `swap-receipt-${r.wallet.slice(0, 6)}.png`; a.click();
}

function Compare({ r }) {
  const [v, setV] = useState(""), [o, setO] = useState(null), [busy, setBusy] = useState(false);
  const go = async (e) => {
    e.preventDefault(); const a = v.trim(); if (!a) return;
    setBusy(true); setO(null);
    setO(await fetch("/api/receipt?wallet=" + encodeURIComponent(a) + "&days=" + (r.days || 30)).then((x) => x.json()).catch(() => ({ error: "Network error." })));
    setBusy(false);
  };
  const rows = o && !o.error ? [["Swaps priced", (x) => x.summary.priced], ["Swapped", (x) => usd(x.summary.volume, 0)], ["Hidden cost", (x) => usd(x.summary.total)], ["Cost per $100 swapped", (x) => usd((x.summary.pct || 0) * 100)], ["Fees and tips", (x) => usd(x.summary.fees)], ["Likely sandwiched", (x) => `${x.summary.sandwiched} of ${x.summary.checked}`], ["Execution score", (x) => x.score.value]] : [];
  return (
    <section className="card no-print">
      <h3>Compare with another wallet <small>same {r.days || 30} days, same method</small></h3>
      <form className="ask small" onSubmit={go}>
        <label htmlFor="vs" className="sr">Wallet to compare</label>
        <input id="vs" value={v} onChange={(e) => setV(e.target.value)} placeholder="Another Solana wallet address" autoComplete="off" spellCheck={false} />
        <button disabled={busy}>{busy ? "Reading…" : "Compare"}</button>
      </form>
      {o?.error && <p className="err">{o.error}</p>}
      {rows.length > 0 && <div className="scroll"><table className="nw"><thead><tr><th></th><th className="r">{short(r.wallet)}</th><th className="r">{short(o.wallet)}</th></tr></thead>
        <tbody>{rows.map(([n, fn]) => <tr key={n}><td>{n}</td><td className="r mono">{fn(r)}</td><td className="r mono">{fn(o)}</td></tr>)}</tbody></table></div>}
    </section>
  );
}

function Swap({ x, t }) {
  const e = x.exec, bad = e?.lossPct > 0.02;
  return (
    <article className={"card swap" + (x.sand?.likely ? " hot" : "")} id={x.sig.slice(0, 12)}>
      <header>
        <span className="dim small">{when(x.time)}</span>
        <span className="chips">{x.dex.map((d) => <span key={d} className="pill info">{d}</span>)}
          {x.sand?.likely ? <span className="pill high" title={"Wallet " + x.sand.attacker}>Sandwiched</span> : x.sand?.inPool ? <span className="pill ok">No sandwich</span> : null}</span>
      </header>
      <p className="pair"><span className="mono">{num(x.sold.amount)}</span> <Tok m={x.sold.mint} t={t} /> <span className="arrow">→</span> <span className="mono">{num(x.bought.amount)}</span> <Tok m={x.bought.mint} t={t} /></p>
      <dl className="lines mono">
        <div><dt>Market value given</dt><dd>{e ? usd(e.gaveUsd) : "not priced"}</dd></div>
        <div><dt>Market value received</dt><dd>{e ? usd(e.gotUsd) : "–"}</dd></div>
        <div className="total"><dt>Execution cost</dt><dd className={bad ? "bad" : ""}>{e ? `${usd(e.lossUsd)} · ${pct(e.lossPct)}` : "–"}</dd></div>
        {e && <div><dt>Range in that minute</dt><dd className="dim">{pct(e.band[0], 1)} to {pct(e.band[1], 1)}</dd></div>}
        <div><dt>Fees and tips</dt><dd>{usd(x.feesUsd, 4)}</dd></div>
        <div><dt className="dim">Priority fee</dt><dd className="dim">{sol(x.fees.priority)}</dd></div>
        {x.fees.jito > 0 && <div><dt className="dim">Jito tip</dt><dd className="dim">{sol(x.fees.jito)}</dd></div>}
        {x.today && <div><dt className="dim">Today vs holding</dt><dd className={"dim" + (x.today.net < 0 ? " bad" : "")}>{usd(x.today.net)}</dd></div>}
      </dl>
      {x.sand?.likely && <div className="sand"><b>Sandwich pattern</b> Wallet <a href={"https://solscan.io/account/" + x.sand.attacker} target="_blank" rel="noreferrer">{short(x.sand.attacker)}</a> traded {x.sand.legs.length} times in this pool within one slot of you{x.sand.botGross != null && <>, netting about {usd(x.sand.botGross)} at trade prices</>}.
        <span className="legs">{x.sand.legs.map((l) => <a key={l.tx} className="src" href={"https://solscan.io/tx/" + l.tx} target="_blank" rel="noreferrer">{l.kind} {usd(l.usd, 0)} ↗</a>)}</span></div>}
      {x.sand?.backrun && <div className="sand soft"><b>Possible back-run</b> Wallet <a href={"https://solscan.io/account/" + x.sand.backrun.wallet} target="_blank" rel="noreferrer">{short(x.sand.backrun.wallet)}</a> traded the other way in the same or next slot ({usd(x.sand.backrun.usd, 0)}). Order inside a slot is not public, so this is a hint, not proof. <a className="src" href={"https://solscan.io/tx/" + x.sand.backrun.tx} target="_blank" rel="noreferrer">trade ↗</a></div>}
      {x.sand?.poolMev?.share > 0 && <p className="meta">Pool bot activity: {pct(x.sand.poolMev.share, 0)} of {x.sand.poolMev.trades} trades around your swap came from wallets that bought and sold within one slot (a proxy for MEV bots).</p>}
      {e && <CheckMath x={x} t={t} />}
      <p className="srcs">
        <a className="src" href={x.sources.tx} target="_blank" rel="noreferrer">Transaction ↗</a>
        {x.sources.candle && <a className="src" href={x.sources.candle} target="_blank" rel="noreferrer">1-min candle ↗</a>}
        {x.sources.trades && <a className="src" href={x.sources.trades} target="_blank" rel="noreferrer">Pool trades ↗</a>}
      </p>
    </article>
  );
}

// "Check the math": every step from the raw inputs, so anyone can redo the receipt by hand.
const GT = "https://api.geckoterminal.com/api/v2/networks/solana/pools/";
function CheckMath({ x, t }) {
  const sym = (m) => t?.[m]?.symbol || short(m), e = x.exec;
  const side = (leg, p) => p && <li><span className="mono">{+leg.amount.toPrecision(8)} {sym(leg.mint)} × {usd(p.mid, p.mid < 0.01 ? 10 : 4)}</span> = <b className="mono">{usd(leg.amount * p.mid)}</b>
    <small>{p.pool ? <> · price = (high + low + close) / 3 of the 1-minute candle: {[p.h, p.l, 3 * p.mid - p.h - p.l].map((v) => usd(v, v < 0.01 ? 10 : 4)).join(" + ")} · <a href={`${GT}${p.pool}/ohlcv/minute?aggregate=1&limit=2&currency=usd&token=${leg.mint}&before_timestamp=${x.time}`} target="_blank" rel="noreferrer">candle ↗</a></> : " · stablecoin, counted at $1"}</small></li>;
  const fsol = x.fees.network + x.fees.priority + x.fees.jito;
  return (
    <details className="math"><summary>Check the math</summary>
      <ol>
        {side(x.sold, x.prices.sold)}{side(x.bought, x.prices.bought)}
        <li>Execution cost = given − received = <b className="mono">{usd(e.gaveUsd)} − {usd(e.gotUsd)} = {usd(e.lossUsd)}</b> ({pct(e.lossPct)} of {usd(e.gaveUsd)})</li>
        <li>Fees = network {sol(x.fees.network)} + priority {sol(x.fees.priority)} + Jito {sol(x.fees.jito)} = {sol(fsol)}{x.feesUsd != null && fsol > 0 && <> × {usd(x.feesUsd / fsol)} per SOL = <b className="mono">{usd(x.feesUsd, 4)}</b></>}</li>
        <li><small>Amounts are the wallet's token balance changes in the <a href={x.sources.tx} target="_blank" rel="noreferrer">transaction ↗</a>. The minute's range uses the best and worst prices inside each candle.</small></li>
      </ol>
    </details>
  );
}

function Ring({ v }) {
  const c = v >= 85 ? "var(--lime)" : v >= 60 ? "var(--amber)" : "var(--coral)";
  return <svg className="ring" viewBox="0 0 80 80" role="img" aria-label={`Score ${v} out of 100`}><circle cx="40" cy="40" r="34" fill="none" stroke="var(--line)" strokeWidth="8" /><circle cx="40" cy="40" r="34" fill="none" stroke={c} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${(v / 100) * 213.6} 213.6`} transform="rotate(-90 40 40)" /><text x="40" y="47" textAnchor="middle" fill="currentColor" fontSize="22" fontWeight="700">{v}</text></svg>;
}

function Insights({ i, t }) {
  const sym = (m) => t?.[m]?.symbol || short(m);
  const tx = (x) => <a className="mono" href={"https://solscan.io/tx/" + x.sig} target="_blank" rel="noreferrer">{x.sig.slice(0, 8)}…</a>;
  const mx = Math.max(0.0001, ...i.days.map((d) => Math.abs(d.pct || 0)));
  return (
    <section className="grid">
      <div className="card">
        <h3>Best and worst fill <small>cost vs the market price that minute; negative = better than market</small></h3>
        {i.best && <p>Best: <b className="mono">{pct(i.best.lossPct)}</b> ({usd(i.best.lossUsd)}) · {tx(i.best)} · {when(i.best.time)}</p>}
        {i.worst && <p>Worst: <b className="mono bad">{pct(i.worst.lossPct)}</b> ({usd(i.worst.lossUsd)}) · {tx(i.worst)} · {when(i.worst.time)}</p>}
        {i.crowd && <><h4>You vs others in the same pool</h4><p>On {i.crowd.n} swaps we found other fills of the same token, same direction, within 20 seconds. You got a better price than their median on <b>{i.crowd.better} of {i.crowd.n}</b>; your typical gap was <b className="mono">{(i.crowd.median > 0 ? "+" : "") + pct(i.crowd.median)}</b> (positive = you paid more).</p></>}
      </div>
      <div className="card">
        <h3>Cost by token</h3>
        <div className="scroll"><table className="nw"><thead><tr><th>Token</th><th className="r">Swaps</th><th className="r">Cost</th><th className="r">Avg buy</th><th className="r">Avg sell</th><th className="r">Now</th></tr></thead>
          <tbody>{i.tokens.slice(0, 8).map((x) => { const P = (v) => v == null ? "–" : usd(v, v < 0.01 ? 8 : v < 1 ? 5 : 2), now = t?.[x.k]?.price ?? null; return <tr key={x.k}><td>{sym(x.k)}</td><td className="r mono">{x.n}</td><td className="r mono">{usd(x.loss)} · {pct(x.pct)}</td><td className="r mono">{P(x.avgBuy)}</td><td className="r mono">{P(x.avgSell)}</td><td className={"r mono" + (x.avgBuy && now ? (now < x.avgBuy ? " bad" : "") : "")}>{P(now)}</td></tr>; })}</tbody></table></div>
        <p className="meta">Average price = USD market value of what you gave (buys) or got (sells), divided by the token amount, at each swap's minute. Now = CoinGecko price.</p>
      </div>
      {i.days.length > 1 && <div className="card">
        <h3>Cost trend <small>hidden cost as % of value swapped, per UTC day</small></h3>
        <div className="trend">{i.days.map((d) => <div key={d.k} title={`${d.k}: ${pct(d.pct)} on ${usd(d.gave, 0)} (${d.n} swaps)`}><i className={d.pct > 0 ? "" : "neg"} style={{ height: 4 + 60 * (Math.abs(d.pct || 0) / mx) + "px" }} /><small>{d.k.slice(5)}</small></div>)}</div>
      </div>}
      <div className="card">
        <h3>Round trips <small>a token sold and bought back (same amount) within 24 h</small></h3>
        {i.trips.length ? <ul className="list">{i.trips.map((x) => <li key={x.out}>{sym(x.mint)} out and back in {x.minutes} min: <b className={"mono" + (x.change < 0 ? " bad" : "")}>{(x.change > 0 ? "+" : "") + pct(x.change)}</b>{x.usd != null && <> ({usd(x.usd)})</>} · execution cost and fees {usd(x.costUsd)}</li>)}</ul> : <p className="dim">None found in these swaps.</p>}
        <h4>Stablecoin swaps that cost over 0.2%</h4>
        {i.stable.length ? <ul className="list">{i.stable.map((x) => <li key={x.sig}>{tx(x)}: <b className="mono bad">{pct(x.lossPct)}</b> ({usd(x.lossUsd)})</li>)}</ul> : <p className="dim">None. USDC ↔ USDT swaps here cost under 0.2%.</p>}
      </div>
    </section>
  );
}

function Patterns({ s }) {
  const max = Math.max(0.0001, ...s.hours.map((h) => Math.abs(h.pct || 0)));
  return (
    <section className="grid">
      <div className="card">
        <h3>Cost by order size</h3>
        <table><thead><tr><th>Size</th><th className="r">Swaps</th><th className="r">Swapped</th><th className="r">Cost</th><th className="r">Worst fill</th></tr></thead>
          <tbody>{s.sizes.map((b) => <tr key={b.name}><td>{b.name}</td><td className="r mono">{b.n}</td><td className="r mono">{usd(b.gave, 0)}</td><td className="r mono">{b.n ? pct(b.pct) : "–"}</td><td className="r mono">{b.worst != null ? pct(b.worst) : "–"}</td></tr>)}</tbody></table>
        <p className="meta">Bigger orders usually move the price more. If one size row is much higher, split those orders. "Worst fill" is your costliest swap of that size: a slippage limit a little above it lets normal trades through and stops a bot from taking more.</p>
      </div>
      <div className="card">
        <h3>Cost by hour <small>UTC, darker = costlier</small></h3>
        <div className="heat">{s.hours.map((h) => <div key={h.h} title={h.n ? `${h.h}:00 UTC · ${h.n} swaps · ${pct(h.pct)}` : `${h.h}:00 UTC · no swaps`} style={{ opacity: h.n ? 0.25 + 0.75 * Math.abs(h.pct) / max : 0.08 }} className={h.pct < 0 ? "good" : ""}><span>{h.h}</span></div>)}</div>
        <p className="meta">Hover a square for its numbers. Empty squares had no swaps.</p>
      </div>
    </section>
  );
}

function csv(r) {
  const head = ["time_utc", "tx", "sold_mint", "sold_amount", "bought_mint", "bought_amount", "route", "market_value_given_usd", "market_value_received_usd", "execution_cost_usd", "execution_cost_pct", "fees_usd", "priority_fee_sol", "jito_tip_sol", "sandwich"];
  const rows = r.rows.map((x) => [new Date(x.time * 1000).toISOString(), x.sig, x.sold.mint, x.sold.amount, x.bought.mint, x.bought.amount, x.dex.join("+"), x.exec?.gaveUsd ?? "", x.exec?.gotUsd ?? "", x.exec?.lossUsd ?? "", x.exec?.lossPct ?? "", x.feesUsd ?? "", x.fees.priority, x.fees.jito, x.sand?.likely ? "likely" : x.sand?.inPool ? "no" : "not checked"]);
  const text = [head, ...rows].map((a) => a.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  a.download = `swap-receipt-${r.wallet.slice(0, 6)}.csv`; a.click();
}
