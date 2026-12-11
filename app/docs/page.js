export const metadata = { title: "Swap Receipt API", description: "Free JSON API: what a Solana wallet's swaps really cost, priced with CoinGecko 1-minute pool candles." };

const Code = ({ children }) => <pre className="card mono small" style={{ overflowX: "auto", whiteSpace: "pre" }}>{children}</pre>;
const F = [
  ["summary.volume", "USD market value given, summed over priced swaps"],
  ["summary.execLoss", "USD lost against the 1-minute market price (DEX fee + price impact + slippage)"],
  ["summary.fees", "USD network fee + priority fee + Jito tip"],
  ["summary.total, summary.pct", "Hidden cost in USD, and as a share of volume"],
  ["summary.sandwiched / checked", "Swaps with a sandwich pattern / swaps found in pool trade data"],
  ["summary.backruns, mevPools", "Possible back-runs; swaps in pools where over 20% of nearby trades were one-slot round trips (proxy)"],
  ["rows[]", "One per swap: sold, bought, dex, exec {gaveUsd, gotUsd, lossUsd, lossPct, band}, fees (SOL), sand, sources (links)"],
  ["score", "0–100 execution score with the reasons that cost points"],
  ["failed, rent", "Failed transactions and fees spent; empty token accounts and the SOL they hold"],
];

export default function Docs() {
  return (
    <main style={{ maxWidth: 900 }}>
      <p className="eyebrow"><a href="/">Swap Receipt</a> · API</p>
      <h1>Swap Receipt API</h1>
      <p className="lead">Free, read-only, no key. The same JSON the site uses. Please keep to a few calls per minute: limits are 20 per hour and 60 per day per IP.</p>
      <h2>Get a receipt</h2>
      <Code>{`GET https://receipt.zerobots.network/api/receipt?wallet=<solana address>

curl "https://receipt.zerobots.network/api/receipt?wallet=C6CAxTMVfTcSNYQCeus2JN3eM18t35NXBd3zcmybShLx"`}</Code>
      <p>Reads the wallet's last 30 days (up to 100 transactions, 30 swaps priced). Takes 10 to 40 seconds. Responses are cached for 5 minutes.</p>
      <table><thead><tr><th>Field</th><th>Meaning</th></tr></thead><tbody>{F.map(([a, b]) => <tr key={a}><td className="mono small">{a}</td><td>{b}</td></tr>)}</tbody></table>
      <h2>One swap</h2>
      <Code>{`GET https://receipt.zerobots.network/api/receipt?tx=<transaction signature>`}</Code>
      <p>The same receipt for a single swap, for the wallet that signed it. Version-0 and version-1 transactions are read.</p>
      <h2>Before you swap</h2>
      <Code>{`GET https://receipt.zerobots.network/api/pretrade?token=<mint>&usd=500&side=buy

curl "https://receipt.zerobots.network/api/pretrade?token=DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263&usd=500&side=buy"`}</Code>
      <p>For the token's top 3 pools: liquidity; what similar fills paid in the last 300 trades (median and 90th percentile, against the other fills in the same minute); trades that look sandwiched, with the bot wallet; a suggested slippage limit; and tips. 30 per hour per IP.</p>
      <h2>Ask about a receipt</h2>
      <Code>{`POST https://receipt.zerobots.network/api/ask
content-type: application/json

{ "question": "Was I sandwiched?", "receipt": <the receipt JSON, rows may be left out> }`}</Code>
      <p>Returns <span className="mono">{`{ answer, facts }`}</span>. Every number in the answer is checked against <span className="mono">facts</span>; an answer that invents a number is rejected. 10 questions per hour per IP.</p>
      <h2>Sources</h2>
      <p>Solana RPC (transactions, fees, token accounts) and the CoinGecko API (onchain pools, 1-minute OHLCV, pool trades). Each swap row links to its transaction, candle and pool trades so any number can be checked by hand. Information, not financial advice.</p>
    </main>
  );
}
