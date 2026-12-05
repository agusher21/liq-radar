# Liq Radar

**Paste any Drift wallet address — instantly see if it's about to get liquidated. 1 move.**

One-page web app for the Solana **Perps and Prediction Markets** hackathon
(main track, $50,000). Built after BanzaiOdds (a Telegram pm-AMM bot) was
stopped for being too complicated to operate — Liq Radar is the opposite:
paste an address, the verdict appears by itself. No wallet connect, no
signing, no transaction, no button, no confirm flow.

## What it shows

- **Health 0–100** (liquidation at 0) with a green / yellow / red verdict
- Leverage, total collateral vs maintenance margin, free collateral,
  unrealized PnL
- Per open perp position: side, size, entry price, current oracle price,
  liquidation price (estimate from the Drift SDK) and distance to liquidation

## Polish — 5 Dec 2026 (post-submit, entry still editable until 9 Dec 04:00 WIB)

- **Action line under every verdict** (pattern: CircuitSOL's escalation ladder
  — each risk state maps to a clear next move): HEALTHY → "No action needed…",
  AT RISK → "Watch it — consider adding collateral…", DANGER → "Act soon…".
- **"Safe" distance** for positions with no liquidation price at any price
  ≥ $0 (was a bare "—" on 2 of the healthy demo's 3 rows); footnote explains it.
- **Prediction-market callout**: when any position is a prediction market
  (symbol contains `PREDICT`), a note says Liq Radar reads perps and
  prediction markets alike — the risky demo shows it live (KAMALA position).
- **Demo chips no longer hardcode health numbers** ("Healthy demo" /
  "Risky demo") — the live accounts' health drifts as their owners trade.
- **Invalid input**: non-base58 input now gets a friendly 400
  ("That doesn't look like a wallet address…") instead of a confusing 502
  from the SDK.
- **Link preview**: `public/og.png` (1200×630) + Open Graph / Twitter
  metadata, and an `icon.svg` favicon.

Health is per-account (Drift subaccount 0) — a wallet address, not a token
name, because thousands of wallets hold the same token and health covers all
of an account's positions + collateral together.

## Stack

- Next.js 15 (App Router) + React 19, deployed on Vercel
- `@drift-labs/sdk` 2.160.0-beta.4 (matches the deployed devnet program
  2.160.0), Drift v2 program
  `dRiftyHA39MWEi3m9aunc5MzRF1JYuBsbn6VPcn33UH`. The server loads the
  SDK's **browser build** (`@drift-labs/sdk/lib/browser`): the node build
  eagerly requires the Yellowstone gRPC native module, whose `.node` binary
  needs GLIBC_2.38 — Vercel's runtime does not have it, so the build fails
  collecting `/api/health`. The browser build has no native dependency and
  the polling HTTP reads behave identically.
- **Devnet only.** Read-only: the server uses a throwaway dummy wallet, never
  signs anything, never touches mainnet or real funds.
- All Drift reads are plain HTTP RPC with **polling** account subscriptions —
  no websocket (devnet `wss://` dies through proxies with EPROTO).

## Run locally

```bash
npm install
npm run dev   # http://localhost:3000
```

## API

```
GET /api/health?address=<base58 wallet address>
```

- `200` — health view JSON (see `src/lib/drift.ts` `HealthView`)
- `400` `missing_address` / `invalid_address` — not a base58 Solana address
- `404` `no_drift_account` — wallet has no Drift account on devnet (sub 0)
- `502` `drift_read_failed` — RPC/SDK read failed

## Demo accounts (devnet)

The two one-tap demo chips point at **real Drift accounts found live on
devnet** — they are owned by other devnet users, not by us. Verified
3 Dec 2026 (values drift as their owners trade):

| Account | Address | Verified state |
| --- | --- | --- |
| Healthy demo | `9qJW4iQ425Bz9DRHTRBtXUs4cd68XTJoFYN9xmF9my7n` | Health 99, lev 0.04x, $2.37M collateral, 3 positions (BTC/SOL/PYTH longs) |
| Risky demo | `2Ym3QkbXGEZSLDSERE6zCuar6fMCHTzvmw2He3MSL1s9` | Health 48, lev 0.48x, $1,495 collateral; SOL-PERP short −121 SOL from $211 entry — only 6.4% from its $95.27 liq price |

Why existing accounts instead of our own: Drift devnet **deposits are
currently broken program-side**. A deposit ix built by the SDK fails
simulation with `SpotMarketNotFound` (6087) in every remaining-accounts
order tried (SDK order, spot-first, spot-only), on SDK 2.156.0 and
2.160.0-beta.4 alike, even though the spot-market-0 account passed in is
genuine (correct discriminator, 776 bytes, market_index 0). The last 40
Drift program transactions on devnet contain zero deposits. The faucet mint
and `initializeUser` still work — only the deposit step fails, so no new
positions can be opened. Fallback: `scripts/scan-positions.cjs` scanned all
3,368 devnet User accounts and found 391 with open perp positions; the two
demo chips above are subaccount-0 accounts from that scan
(`scripts/shortlist-demo.cjs`).

## Deploy

```bash
vercel --prod   # from this directory; Root Directory = liq-radar
```

Pushes do NOT auto-redeploy — redeploy via the Vercel CLI after each push.

Live: **https://liq-radar.vercel.app**

## Demo video

`demo-video/liq-radar-demo-v1.mp4` (32s, 1280×900) — real screen recording
of the app being used (paste → verdict, demo chips, invalid input), with
voiceover in short sentences + room tone underneath. Recorded with
`demo-video/record.cjs` (Playwright video capture against the local build —
the VM's Chromium cannot reach the public internet, so the live URL could
not be recorded directly; the page is the same production build).
Final-media check passed: narration covers every scene, room tone mean
−58.8 dB vs narration −27.6 dB (~31 dB below), no clipping (max −3.9 dB).

## Hackathon

- Hackathon: https://hackathons.solana.com/hackathons/perps-and-prediction-markets
- Submissions close Wed 9 Dec 2026 04:00 WIB. Judges: World, Phoenix, Solflare.
