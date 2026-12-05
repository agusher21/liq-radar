import { NextResponse } from "next/server";
import { fetchHealth, NoDriftAccountError } from "@/lib/drift";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * GET /api/health?address=<base58 wallet address>
 *
 * Reads ONE Drift account (subaccount 0) on devnet and returns its
 * liquidation health. Read-only, HTTP RPC only, no websocket, no signing.
 *
 * Errors:
 *  - 400 missing_address / invalid_address — the input is not a base58 pubkey
 *  - 404 no_drift_account — the wallet has no Drift account on devnet (sub 0)
 *  - 502 drift_read_failed — RPC/SDK read failed (message is sanitised)
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const address = (searchParams.get("address") ?? "").trim();

  if (!address) {
    return NextResponse.json(
      { error: "missing_address", message: "Paste a Drift wallet address first." },
      { status: 400 }
    );
  }
  if (address.length < 32 || address.length > 44) {
    return NextResponse.json(
      {
        error: "invalid_address",
        message: "That doesn't look like a wallet address — paste a base58 Solana address (44 characters).",
      },
      { status: 400 }
    );
  }
  // Base58 alphabet only — anything else (0, O, I, l, spaces, punctuation)
  // is not a Solana address, so reject it here with a friendly 400 instead
  // of letting the SDK throw and surfacing a confusing 502.
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) {
    return NextResponse.json(
      {
        error: "invalid_address",
        message: "That doesn't look like a wallet address — paste a base58 Solana address (44 characters).",
      },
      { status: 400 }
    );
  }

  try {
    const view = await fetchHealth(address);
    return NextResponse.json(view, { status: 200 });
  } catch (err) {
    if (err instanceof NoDriftAccountError) {
      return NextResponse.json(
        {
          error: "no_drift_account",
          message: "This wallet has no Drift account on devnet yet (subaccount 0). Try a demo account below.",
        },
        { status: 404 }
      );
    }
    const message = err instanceof Error ? err.message : "Unknown error";
    // Never leak stack traces or RPC internals to the client.
    const safe = message.length > 200 ? message.slice(0, 200) + "…" : message;
    console.error("[/api/health]", address, safe);
    return NextResponse.json(
      { error: "drift_read_failed", message: `Couldn't read devnet right now: ${safe}` },
      { status: 502 }
    );
  }
}
