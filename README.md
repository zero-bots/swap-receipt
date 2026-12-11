# Swap Receipt by ZeroBots

**What did your Solana swaps really cost?** Paste a wallet and get a receipt for every recent swap: the price you got against the market price that minute, the fees and Jito tips you paid, and whether a bot sandwiched you. Every number links to its source.

Live: https://receipt.zerobots.network · Telegram bot: https://t.me/ZeroBotsReceiptBot (`/check <wallet>`, `/watch <wallet>` for a daily report) · API: https://receipt.zerobots.network/docs

Work in progress for the Long Tail hackathon (CoinGecko API × Solana), Trading & Financial Markets track. Built from 11 Dec 2026; a new project, separate from Token Scout.

## Run it
```
npm install
cp .env.example .env.local   # add your CoinGecko key and a Solana RPC URL
npm run dev
```
