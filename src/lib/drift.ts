/**
 * Server-only Drift reads for Liq Radar.
 *
 * The Drift SDK (@drift-labs/sdk@2.160.0-beta.4) ships a CJS build, so this
 * module loads it explicitly via createRequire and never touches ESM `import`
 * for the SDK (same pattern as the pm-AMM dashboard's src/lib/solana.ts).
 *
 * BROWSER BUILD, not the node build: the node build eagerly requires the
 * Yellowstone gRPC native module (@triton-one/yellowstone-grpc-napi), whose
 * .node binary needs GLIBC_2.38 — Vercel's runtime does not have it, so the
 * build fails collecting /api/health. The browser build has no native
 * dependency (its grpc chain is JS-only) and loads fine on Vercel; we only
 * use polling HTTP reads, never grpc or websockets, so the browser build
 * behaves identically for our calls. Verified: require() of the browser
 * build works in Node and the health reads are byte-identical.
 *
 * READ-ONLY: a throwaway dummy wallet is used — no keypair, no signer, no
 * transaction is ever built or sent. All reads are plain HTTP RPC.
 *
 * NO WEBSOCKET, ever (INTEGRATION_SPEC §9 lesson 2: wss:// dies through the
 * VM egress proxy with EPROTO). The DriftClient + User are created with
 * polling account subscriptions (BulkAccountLoader), and every request does
 * one explicit fetchAccounts() round, then unsubscribes.
 */

import { createRequire } from "module";
import { DRIFT_PROGRAM_ID, RPC_URL } from "./constants";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const require = createRequire(import.meta.url);
// A single require() keeps exactly one copy of @solana/web3.js in play
// (two copies break `instanceof PublicKey`).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Connection, PublicKey, Keypair }: any = require("@solana/web3.js");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const driftSdk: any = require("@drift-labs/sdk/lib/browser");
const {
  DriftClient,
  BulkAccountLoader,
  Wallet,
  initialize,
  convertToNumber,
  BASE_PRECISION,
  QUOTE_PRECISION,
  MARGIN_PRECISION,
  PRICE_PRECISION,
} = driftSdk;

export interface PositionView {
  marketIndex: number;
  symbol: string;
  direction: "long" | "short";
  /** Base size in whole units (e.g. SOL). Signed: negative = short. */
  baseSize: number;
  /** Notional value in USDC at the current oracle price. */
  notionalUsdc: number;
  entryPrice: number;
  oraclePrice: number;
  /** Liquidation price from the Drift SDK. Label it ESTIMATE in the UI. */
  liqPrice: number;
  /** (oraclePrice - liqPrice) / oraclePrice for longs, mirrored for shorts. */
  liqDistancePct: number;
  unrealizedPnlUsdc: number;
}

export interface HealthView {
  address: string;
  subAccountId: number;
  userAccount: string;
  /** 0–100. Liquidation at 0. */
  health: number;
  leverage: number;
  totalCollateralUsdc: number;
  initialMarginUsdc: number;
  maintenanceMarginUsdc: number;
  freeCollateralUsdc: number;
  unrealizedPnlUsdc: number;
  positions: PositionView[];
  /** Slot the data was read at (null if the loader did not report one). */
  slot: number | null;
  checkedAt: string;
}

export class NoDriftAccountError extends Error {
  constructor(address: string) {
    super(`No Drift account found for ${address} on devnet (subaccount 0)`);
    this.name = "NoDriftAccountError";
  }
}

/** 10 s in-memory cache per address — one visitor hammering paste costs one RPC round. */
const cache = new Map<string, { at: number; data: HealthView }>();
const CACHE_TTL_MS = 10_000;

function healthBand(health: number, positions: PositionView[]): string {
  if (positions.length === 0) return "no-positions";
  if (health <= 0) return "liquidated";
  if (health < 20) return "danger";
  if (health < 50) return "at-risk";
  return "healthy";
}

export async function fetchHealth(address: string): Promise<HealthView & { band: string }> {
  const cached = cache.get(address);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return { ...cached.data, band: healthBand(cached.data.health, cached.data.positions) };
  }

  let authority: any;
  try {
    authority = new PublicKey(address);
  } catch {
    throw new Error(`Invalid address: "${address}" is not a base58 Solana public key`);
  }

  const sdkConfig = initialize({ env: "devnet" });
  const connection = new Connection(RPC_URL, {
    commitment: "confirmed",
    // §9 lesson 7: the 30 s default confirm timeout is too short through
    // this proxy; 90 s, and a timeout never means the tx failed.
    confirmTransactionInitialTimeout: 90_000,
  });
  const dummyWallet = new Wallet(Keypair.generate());
  const accountLoader = new BulkAccountLoader(connection, "confirmed", 1000);
  const driftClient = new DriftClient({
    connection,
    wallet: dummyWallet,
    env: "devnet",
    programID: new PublicKey(DRIFT_PROGRAM_ID),
    accountSubscription: { type: "polling", accountLoader },
  });

  try {
    // addUser returns true even for a nonexistent account (the polling
    // subscribe just registers it) — so existence is checked directly
    // with a plain RPC read, not via the subscriber.
    await driftClient.addUser(0, authority);
    const user = driftClient.getUser(0, authority);
    if (!(await user.exists())) throw new NoDriftAccountError(address);

    await driftClient.subscribe();
    // One explicit fetch round — never trust a subscription to have data yet.
    await driftClient.fetchAccounts();

    let userAccount;
    try {
      userAccount = user.getUserAccount();
    } catch {
      throw new NoDriftAccountError(address);
    }
    if (!userAccount) throw new NoDriftAccountError(address);

    const health: number = user.getHealth();
    const leverage: number = convertToNumber(user.getLeverage(), MARGIN_PRECISION);
    const totalCollateralUsdc: number = convertToNumber(user.getTotalCollateral(), QUOTE_PRECISION);
    const initialMarginUsdc: number = convertToNumber(user.getInitialMarginRequirement(), QUOTE_PRECISION);
    const maintenanceMarginUsdc: number = convertToNumber(user.getMaintenanceMarginRequirement(), QUOTE_PRECISION);
    const freeCollateralUsdc: number = convertToNumber(user.getFreeCollateral(), QUOTE_PRECISION);
    const unrealizedPnlUsdc: number = convertToNumber(user.getUnrealizedPNL(), QUOTE_PRECISION);

    const positions: PositionView[] = [];
    for (const pos of userAccount.perpPositions ?? []) {
      if (!pos.baseAssetAmount || pos.baseAssetAmount.isZero()) continue;
      const marketIndex: number = pos.marketIndex;
      const marketCfg = (sdkConfig.PERP_MARKETS as any[]).find((m) => m.marketIndex === marketIndex);
      const symbol: string = marketCfg?.symbol ?? `PERP-${marketIndex}`;
      const baseSize: number = convertToNumber(pos.baseAssetAmount, BASE_PRECISION);
      const direction: "long" | "short" = baseSize > 0 ? "long" : "short";
      const oracleData = driftClient.getOracleDataForPerpMarket(marketIndex);
      const oraclePrice: number = convertToNumber(oracleData.price, PRICE_PRECISION);
      // Entry price: quote entry amount / base amount (both in their precisions).
      const quoteEntry: number = convertToNumber(pos.quoteEntryAmount, QUOTE_PRECISION);
      const entryPrice: number = baseSize !== 0 ? Math.abs(quoteEntry / baseSize) : 0;
      let liqPrice = 0;
      try {
        liqPrice = convertToNumber(user.liquidationPrice(marketIndex), PRICE_PRECISION);
      } catch {
        liqPrice = 0; // SDK cannot price it (e.g. dust position) — show as unknown.
      }
      const notionalUsdc = Math.abs(baseSize) * oraclePrice;
      const liqDistancePct =
        oraclePrice > 0 && liqPrice > 0
          ? direction === "long"
            ? ((oraclePrice - liqPrice) / oraclePrice) * 100
            : ((liqPrice - oraclePrice) / oraclePrice) * 100
          : 0;
      let pnlUsdc = 0;
      try {
        pnlUsdc = convertToNumber(user.getUnrealizedPNL(true, marketIndex), QUOTE_PRECISION);
      } catch {
        pnlUsdc = 0;
      }
      positions.push({
        marketIndex,
        symbol,
        direction,
        baseSize,
        notionalUsdc,
        entryPrice,
        oraclePrice,
        liqPrice,
        liqDistancePct,
        unrealizedPnlUsdc: pnlUsdc,
      });
    }

    const view: HealthView = {
      address,
      subAccountId: 0,
      userAccount: user.userAccountPublicKey.toBase58(),
      health,
      leverage,
      totalCollateralUsdc,
      initialMarginUsdc,
      maintenanceMarginUsdc,
      freeCollateralUsdc,
      unrealizedPnlUsdc,
      positions,
      slot: typeof accountLoader.getSlot === "function" ? accountLoader.getSlot() : null,
      checkedAt: new Date().toISOString(),
    };
    cache.set(address, { at: Date.now(), data: view });
    return { ...view, band: healthBand(health, positions) };
  } finally {
    try {
      await driftClient.unsubscribe();
    } catch {
      // Best-effort cleanup only — the response matters, not the teardown.
    }
    try {
      accountLoader.stopPolling();
    } catch {
      // Ignore.
    }
  }
}
