<img src="public/logo-512.png" width="96" alt="Swap Receipt logo">

# Swap Receipt by ZeroBots

**What did your Solana swaps really cost?** Paste a wallet and get a receipt for every recent swap: the price you got against the market price that minute, the fees and Jito tips you paid, and whether a bot sandwiched you. Every number links to its source.

![Swap Receipt web app](.github/screenshot.png)

- Web app: https://receipt.zerobots.network
- Telegram bot: https://t.me/ZeroBotsReceiptBot (`/check <wallet>` for the last 24 hours, `/watch <wallet>` for a daily report)
- Free JSON API: https://receipt.zerobots.network/docs
- Demo video (2:25): https://youtu.be/HcfPpwu4pns

## Judge in 60 seconds

No install, no key, nothing to sign.
1. Open https://receipt.zerobots.network and click **Try → Sandwiched swap**. You get a real $26k WIF sell from 14 Dec 2026 that shows the sandwich pattern: a wallet sold WIF in the same slot and bought back in the next. The receipt shows that wallet, its trades with Solscan links, the swap's $97 loss against the market that minute and the $88 Jito tip it paid.
2. Open **Check the math** on the swap card. Every step (token amounts from the transaction, the CoinGecko 1-minute candle, the subtraction) links to its source, so you can redo the number by hand.
3. Click **Try → Active trader** for a normal wallet: 30 swaps priced, coverage shown under the headline ("30 of 30 swaps priced"), score, patterns, insights.
4. Scroll to **Before you swap**, click BONK: what similar fills just paid, a slippage limit and recent sandwiched trades in its pools.
5. API in one line: `curl "https://receipt.zerobots.network/api/receipt?tx=3NLH2CStq9s5yrGpsky2dy8zDAadAkCSPjfPYTixoSNt5gnTTmmR2SdSpmBRjh2krtCdvz5Mg8eQZMC2YgSgqdF1"`

| Receipt (desktop) | Phone |
|---|---|
| ![Receipt, desktop, dark](docs/x/desktop_dark.png) | ![Receipt, phone](docs/x/mobile_dark.png) |
| ![Receipt, desktop, light](docs/x/desktop_light.png) | ![Telegram daily report](docs/x/telegram.png) |

Built for the Long Tail hackathon (CoinGecko API × Solana), Trading & Financial Markets track.

## What is new

Everything in this repository was written from 11 December 2026, during the hackathon. It is a new project, separate from our earlier Token Scout entry. Two small helpers were copied from Token Scout and are marked here:
- `lib/sources.js` (cached fetch, CoinGecko plan switch, Solana RPC call)
- `lib/limit.js` (per-IP rate limit)

The page styles started from Token Scout's stylesheet and were then reworked for this app.

## What a receipt shows

| Line | How it is measured |
|---|---|
| **Price vs market** | Both sides of the swap are priced with the CoinGecko 1-minute candle of each token's main pool at the swap's minute. Market value given minus market value received is the execution cost: DEX fee, price impact and slippage together. The candle's high and low give a range, so you can see how sure the number is. |
| **Fees and tips** | Network fee, priority fee and Jito tip, read from the transaction itself. |
| **Sandwich check** | CoinGecko pool trades within one slot of your swap. A wallet trading your way just before you and the other way just after you is the sandwich pattern. Shown as "likely", with the bot's legs linked. |
| **Possible back-run** | Another wallet trading the other way in the same or next slot. Order inside a slot is not public, so this is labelled a hint. |
| **Pool bot activity** | Share of nearby trades made by wallets that bought and sold within one slot. A proxy for MEV bots, labelled as one. |
| **Execution score** | 0–100. Points come off for hidden cost, sandwiches, failed transactions and high fees; each deduction is listed. |
| **Rent you can reclaim** | Empty token accounts and the SOL locked in them. |
| **Patterns** | Cost by order size (with your worst fill, a guide for your slippage limit) and by hour of day. |

Also: 7 / 30 / 90-day periods, compare two wallets, cost by DEX route, CSV and PDF export, share image, and **Ask AI**: questions answered only from the receipt's numbers. The server checks every number in the AI's answer against a list of facts and rejects any answer with a number that is not there.

### Before you swap

Pick a token and an amount. For the token's top 3 pools, the app reads the last 300 trades from CoinGecko and shows:
- what fills near your size paid against the other fills in the same minute (median and 90th percentile);
- trades that look sandwiched, with the bot's wallet and a link to a receipt for that swap;
- a slippage limit taken from those fills, and the pool with the lowest typical cost.

It turns the receipt from a look back into a check you run before you trade.

### Check the math

Every swap card has a "Check the math" panel. It shows each step: the amounts from the transaction, the candle's high, low and close and the price taken from them, and the subtraction that gives the execution cost. Each step links to its source, so a reader can redo the numbers by hand.

### One swap

Paste a transaction signature instead of a wallet to get the receipt for that single swap. Version-1 Solana transactions are read as well as version 0.

## Telegram bot

[@ZeroBotsReceiptBot](https://t.me/ZeroBotsReceiptBot) sends the same receipt to Telegram.
- `/check <wallet>`: the last 24 hours, now.
- `/watch <wallet>`: a daily report around 01:00 UTC, with the change since the previous report, and an hourly check that alerts once for each new swap that looks sandwiched (a GitHub Actions schedule calls `/api/cron?job=sandwich`). Up to 3 wallets per chat.
- `/webhook <https URL>`: also POST each sandwich alert as JSON to your own URL (public https only). `/webhook off` stops it.
- `/list`, `/unwatch <wallet>`, `/help`.

The bot is read-only. It never asks for keys, seed phrases or signatures. Watched wallets are stored in Upstash Redis.

The site also keeps a public board of sandwich bots caught by receipts. Each victim swap is counted once, and only bot wallets are stored.

## More in this build

- **Insights tab:** best and worst fill, your price against other fills in the same pool within 20 s, cost by token with average buy and sell price against today's price, cost per day, round trips (a token sold and bought back within 24 h), stablecoin swaps that cost over 0.2%.
- **On the receipt:** lost on sandwiched swaps, hidden cost per year at this pace, and these swaps valued at today's prices against holding.
- **Before you swap:** token checklist (red / amber / green with reasons), one order vs five from Jupiter quotes, calmest hour, each pool's price against the others.
- **Several wallets:** up to 5 in one receipt, with a per-wallet table.
- **Bot-heavy pools:** trending Solana pools ranked by bot-like trades.
- **Share card and embed:** `/api/card?wallet=…` returns a 1200×630 PNG.
- **MCP server for AI agents:** `/api/mcp` with `estimate_swap_cost` and `swap_receipt`.
- **Data sources** listed on [/docs](https://receipt.zerobots.network/docs#sources).

## How it uses the CoinGecko API

All market data comes from the CoinGecko onchain (GeckoTerminal) API, Pro plan:
- `GET /onchain/networks/solana/tokens/{mint}/pools`: each token's main pool.
- `GET /onchain/networks/solana/pools/{pool}/ohlcv/minute?aggregate=1&before_timestamp=…`: the 1-minute candle at the swap's minute (price vs market and its range).
- `GET /onchain/networks/solana/pools/{pool}/trades/range?from=…&to=…`: pool trades within ±20 s of the swap (sandwich, back-run, pool bot activity).
- `GET /onchain/networks/solana/tokens/multi/{mints}`: token symbols and icons.
- `GET /onchain/networks/solana/pools/{pool}/trades`: the last 300 trades of a token's top pools, for "Before you swap" and the bot-heavy pools board.
- `GET /onchain/networks/solana/tokens/{mint}/info`: mint and freeze authority, honeypot flag, holders and top-10 share, GeckoTerminal score (token checklist).
- `GET /onchain/networks/solana/pools/{pool}/ohlcv/hour`: median price swing inside each UTC hour over 7 days (calmest hour to trade, a proxy for slippage risk).
- `GET /onchain/networks/solana/trending_pools`: the pools for the bot-heavy board.

"One order or five?" uses the free Jupiter quote API at request time; it is labelled as a quote, not a past price.

Without a key, the app falls back to the public API (last 24 hours of trades only, lower rate limits).

## How it uses Solana

- `getSignaturesForAddress` and `getTransaction` (jsonParsed) through a Solana RPC: swap detection from token and SOL balance changes, fees, priority fee and Jito tips paid to the known Jito tip accounts, and the DEX programs used.
- `getTokenAccountsByOwner` (SPL Token and Token-2022): empty accounts and their reclaimable rent.
- "Use my wallet" asks Phantom only for the public address. Nothing is ever signed.

## Limits

- Reads the latest 100 transactions of the period and prices up to 30 swaps. Only simple swaps are counted (one token out, one in); transfers and LP moves are skipped.
- 1-minute candles are a market reference, not the exact price at your transaction's moment. The range shows how much that minute moved.
- Sandwich and back-run detection is a pattern, not proof.
- Information, not financial advice.

## Run it

```
npm install
cp .env.example .env.local   # CoinGecko key and a Solana RPC URL
npm run dev
npm test
```

Optional environment variables: `ANTHROPIC_API_KEY` (Ask AI), `TELEGRAM_BOT_TOKEN` (bot), `KV_REST_API_URL` / `KV_REST_API_TOKEN` (Upstash, for watch lists and the bot board). Without them the app runs and those features stay off.

## Credits

Data: [CoinGecko API](https://www.coingecko.com/en/api) and Solana RPC. Built by [ZeroBots](https://zerobots.network), contact@zerobots.network. MIT licence.
