/**
 * Shared constants — Liq Radar.
 *
 * DEVNET ONLY. Read-only app: no keypair, no signer, no transaction is ever
 * built or sent from this site. Drift program + devnet USDC mint are the
 * canonical Drift v2 devnet values (see @drift-labs/sdk `initialize`).
 */
export const RPC_URL = "https://api.devnet.solana.com";
export const DRIFT_PROGRAM_ID = "dRiftyHA39MWEi3m9aunc5MzRF1JYuBsbn6VPcn33UH";
export const USDC_MINT = "8zGuJQqwhZafTah7Uc7Z4tXRnguqkn5KLFAP8oV6PHe2";
export const TOKEN_FAUCET_PROGRAM_ID = "V4v1mQiAdLz4qwckEb45WqHYceYizoib39cDBHSWfaB";

/**
 * Demo accounts (Drift subaccount 0, devnet) — REAL accounts found live on
 * devnet, not created by us: Drift devnet deposits are currently broken
 * program-side (deposit ix fails with SpotMarketNotFound 6087 in every
 * remaining-accounts order, SDK 2.156 and 2.160-beta.4 alike; 0 deposits in
 * the last 40 program txs), so we scanned devnet for existing User accounts
 * with open perp positions instead (see scripts/scan-positions.cjs).
 *
 * These are live accounts owned by other devnet users: their positions and
 * health WILL drift over time as their owners trade. Verified 3 Dec 2026:
 *  - healthy: health 99, lev 0.04x, $2.37M collateral, 3 positions
 *  - risky:   health 48, lev 0.48x, $1,495 collateral; SOL-PERP short
 *             -121 SOL from $211 entry — only 6.4% from its $95.27 liq price.
 */
export const DEMO_ACCOUNTS: { label: string; kind: "healthy" | "risky"; address: string }[] = [
  { label: "Healthy demo · health 99", kind: "healthy", address: "9qJW4iQ425Bz9DRHTRBtXUs4cd68XTJoFYN9xmF9my7n" },
  { label: "Risky demo · health 48", kind: "risky", address: "2Ym3QkbXGEZSLDSERE6zCuar6fMCHTzvmw2He3MSL1s9" },
];
