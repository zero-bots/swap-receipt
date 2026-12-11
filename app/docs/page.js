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
      <h2>Several wallets</h2>
      <Code>{`GET https://receipt.zerobots.network/api/receipt?wallet=<a>,<b>,<c>&days=30`}</Code>
      <p>Up to 5 wallets in one receipt: rows merged and summed, plus <span className="mono">perWallet</span> (swaps, volume, hidden cost, score for each).</p>
      <h2>Insights</h2>
      <p>Every receipt also has <span className="mono">summary.insights</span>, computed from its own rows: best and worst fill; cost by token with average buy and sell price; cost per UTC day; round trips (sold and bought back within 24 h, with the change in the token you started with); stablecoin swaps that cost over 0.2%; and <span className="mono">crowd</span>, your price against other fills of the same token, same direction, in the same pool within 20 seconds.</p>
      <h2>Before you swap</h2>
      <Code>{`GET https://receipt.zerobots.network/api/pretrade?token=<mint>&usd=500&side=buy

curl "https://receipt.zerobots.network/api/pretrade?token=DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263&usd=500&side=buy"`}</Code>
      <p>For the token's top 3 pools: liquidity; what similar fills paid in the last 300 trades (median and 90th percentile, against the other fills in the same minute); trades that look sandwiched, with the bot wallet; a suggested slippage limit; and tips. 30 per hour per IP.</p>
      <p>Also returns: <span className="mono">light</span> (a red / amber / green checklist from CoinGecko token info: mint and freeze authority, honeypot flag, top-10 holder share, liquidity, GeckoTerminal score); <span className="mono">split</span> (one order vs five fifth-size orders, from Jupiter quotes at request time); <span className="mono">hours</span> (median price swing inside each UTC hour from the top pool's hourly candles, last 7 days, a proxy for slippage risk); and <span className="mono">pools[].dev</span> (each pool's price against the median of the three).</p>
      <h2>Most bot-heavy trending pools</h2>
      <Code>{`GET https://receipt.zerobots.network/api/pools`}</Code>
      <p>CoinGecko's 20 trending Solana pools, each with the share of its last 300 trades made by wallets that bought and sold within one slot (a proxy for MEV bots) and the trades that look sandwiched. Cached 30 minutes.</p>
      <h2>For AI agents (MCP)</h2>
      <Code>{`POST https://receipt.zerobots.network/api/mcp   (Streamable HTTP, JSON-RPC)

claude mcp add --transport http swap-receipt https://receipt.zerobots.network/api/mcp`}</Code>
      <p>Two read-only tools: <span className="mono">estimate_swap_cost</span> (token, usd, side) before a swap, and <span className="mono">swap_receipt</span> (wallet, days) after. Same data and limits as the endpoints above.</p>
      <h2>Share card and embed</h2>
      <Code>{`<img src="https://receipt.zerobots.network/api/card?wallet=<address>&days=30" width="600" alt="Swap receipt">`}</Code>
      <p>A 1200×630 PNG of the receipt's headline numbers, for posts or any web page. Cached 1 hour.</p>
      <h2>Sandwich alerts</h2>
      <p>In Telegram, <a href="https://t.me/ZeroBotsReceiptBot">@ZeroBotsReceiptBot</a> <span className="mono">/watch &lt;wallet&gt;</span> sends a daily report and, once an hour, an alert for each new swap that looks sandwiched. <span className="mono">/webhook https://…</span> also POSTs each alert as JSON: <span className="mono">{`{ event: "sandwich", wallet, tx, time, bot, lossUsd, receipt }`}</span>. Public https URLs only.</p>
      <h2>Ask about a receipt</h2>
      <Code>{`POST https://receipt.zerobots.network/api/ask
content-type: application/json

{ "question": "Was I sandwiched?", "receipt": <the receipt JSON, rows may be left out> }`}</Code>
      <p>Returns <span className="mono">{`{ answer, facts }`}</span>. Every number in the answer is checked against <span className="mono">facts</span>; an answer that invents a number is rejected. 10 questions per hour per IP.</p>
      <h2 id="sources">Data sources</h2>
      <table><thead><tr><th>Source</th><th>Used for</th></tr></thead><tbody>
        <tr><td>Solana RPC: getSignaturesForAddress, getTransaction, getTokenAccountsByOwner</td><td>Your swaps, network fee, priority fee, Jito tip, failed transactions, empty token accounts</td></tr>
        <tr><td>CoinGecko onchain: pools/&#123;pool&#125;/ohlcv/minute</td><td>Market price at the minute of each swap (the receipt's reference price)</td></tr>
        <tr><td>CoinGecko onchain: pools/&#123;pool&#125;/trades, trades/range</td><td>Sandwich check, other fills near yours, before-you-swap costs, bot-heavy pools</td></tr>
        <tr><td>CoinGecko onchain: tokens/&#123;mint&#125;/pools, tokens/&#123;mint&#125;/info, tokens/multi, trending_pools, ohlcv/hour</td><td>Pools and liquidity, token checklist, today's prices, trending pools, calmest hour</td></tr>
        <tr><td>Jupiter quote API (lite-api.jup.ag)</td><td>One order vs five, at request time only</td></tr>
        <tr><td>Anthropic Claude (Haiku)</td><td>Ask AI: answers in words from the receipt's own numbers; numbers are checked</td></tr>
      </tbody></table>
      <p>Each swap row links to its transaction, candle and pool trades so any number can be checked by hand. What is a proxy is labelled as one. Nothing is stored about you except, if you use the Telegram bot, the wallets you watch. Information, not financial advice.</p>
    </main>
  );
}
