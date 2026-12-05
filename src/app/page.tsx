"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DEMO_ACCOUNTS } from "@/lib/constants";

type Band = "healthy" | "at-risk" | "danger" | "liquidated" | "no-positions";

interface PositionView {
  marketIndex: number;
  symbol: string;
  direction: "long" | "short";
  baseSize: number;
  notionalUsdc: number;
  entryPrice: number;
  oraclePrice: number;
  liqPrice: number;
  liqDistancePct: number;
  unrealizedPnlUsdc: number;
}

interface HealthView {
  address: string;
  subAccountId: number;
  userAccount: string;
  health: number;
  leverage: number;
  totalCollateralUsdc: number;
  initialMarginUsdc: number;
  maintenanceMarginUsdc: number;
  freeCollateralUsdc: number;
  unrealizedPnlUsdc: number;
  positions: PositionView[];
  band: Band;
  checkedAt: string;
}

type Status =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ok"; data: HealthView };

const BAND_LABEL: Record<Band, { text: string; cls: string; action: string }> = {
  healthy: {
    text: "HEALTHY — far from liquidation",
    cls: "band-healthy",
    action: "No action needed — this account can absorb a big price move before any liquidation.",
  },
  "at-risk": {
    text: "AT RISK — watch this account",
    cls: "band-atrisk",
    action: "Watch it — consider adding collateral or trimming the position closest to liquidation.",
  },
  danger: {
    text: "DANGER — close to liquidation",
    cls: "band-danger",
    action: "Act soon — add collateral or close positions; a small price move can liquidate this account.",
  },
  liquidated: {
    text: "LIQUIDATED — health is 0",
    cls: "band-danger",
    action: "Health is 0 — this account is at or below its liquidation point.",
  },
  "no-positions": {
    text: "NO POSITIONS — nothing to liquidate",
    cls: "band-neutral",
    action: "Nothing to do — no open positions to liquidate.",
  },
};

function fmtUsd(n: number): string {
  const sign = n < 0 ? "−$" : "$";
  return `${sign}${Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

function fmtNum(n: number, digits = 2): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits });
}

export default function Home() {
  const [input, setInput] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [activeDemo, setActiveDemo] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const fetchHealth = useCallback(async (address: string) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setStatus({ kind: "loading" });
    try {
      const res = await fetch(`/api/health?address=${encodeURIComponent(address)}`, {
        signal: ctrl.signal,
      });
      const body = await res.json();
      if (!res.ok) {
        setStatus({ kind: "error", message: body.message ?? "Couldn't read that account." });
        return;
      }
      setStatus({ kind: "ok", data: body as HealthView });
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      setStatus({ kind: "error", message: "Network error — check your connection and try again." });
    }
  }, []);

  // Debounced auto-fetch: paste → verdict appears, no button, no confirm.
  useEffect(() => {
    const value = input.trim();
    setActiveDemo(null);
    if (timer.current) clearTimeout(timer.current);
    if (!value) {
      setStatus({ kind: "idle" });
      return;
    }
    if (value.length < 32) {
      // Too short to be an address — wait for the rest of the paste.
      setStatus({ kind: "idle" });
      return;
    }
    timer.current = setTimeout(() => void fetchHealth(value), 400);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [input, fetchHealth]);

  const useDemo = (address: string) => {
    if (!address) return;
    setActiveDemo(address);
    setInput(address);
    void fetchHealth(address);
  };

  const data = status.kind === "ok" ? status.data : null;
  const band = data ? BAND_LABEL[data.band] : null;
  const healthPct = data ? Math.max(0, Math.min(100, data.health)) : 0;

  return (
    <div>
      <section className="hero">
        <h1>
          Liq Radar <span className="hero-sub">— will this wallet get liquidated?</span>
        </h1>
        <p className="hero-line">
          Paste any Drift wallet address. The verdict appears by itself — <strong>1 move</strong>.
          No wallet connect, no signing, no transaction.
        </p>
      </section>

      <section className="panel">
        <label className="field-label" htmlFor="wallet-input">
          Drift wallet address <span className="field-hint">(the address, not a token name — health is per-account)</span>
        </label>
        <input
          id="wallet-input"
          ref={inputRef}
          className="address-input"
          type="text"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Paste a base58 wallet address, e.g. 7xKX…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <div className="demo-row">
          <span className="demo-label">Try one tap:</span>
          {DEMO_ACCOUNTS.map((d) =>
            d.address ? (
              <button
                key={d.kind}
                className={`demo-chip demo-${d.kind} ${activeDemo === d.address ? "active" : ""}`}
                onClick={() => useDemo(d.address)}
                type="button"
              >
                {d.kind === "healthy" ? "🟢" : "🔴"} {d.label}
              </button>
            ) : null
          )}
          {DEMO_ACCOUNTS.every((d) => !d.address) && (
            <span className="demo-pending">Demo accounts are being set up — paste any Drift address above meanwhile.</span>
          )}
        </div>
      </section>

      {status.kind === "loading" && (
        <section className="panel status-line">
          <span className="spinner" aria-hidden="true" /> Reading devnet…
        </section>
      )}

      {status.kind === "error" && (
        <section className="panel error-box" role="alert">
          {status.message}
        </section>
      )}

      {data && band && (
        <section className="panel result">
          <div className="verdict-row">
            <div className="health-block">
              <div className="health-num" data-band={data.band}>
                {fmtNum(data.health, 0)}
                <span className="health-of">/100</span>
              </div>
              <div className="health-label">account health</div>
            </div>
            <div className="verdict-block">
              <div className={`verdict ${band.cls}`}>{band.text}</div>
              <div className="verdict-sub">
                {data.positions.length === 0
                  ? "This account holds collateral but has no open perp positions."
                  : `Liquidation at health 0. ${data.positions.length} open perp position${data.positions.length > 1 ? "s" : ""}.`}
              </div>
              <div className="verdict-action">{band.action}</div>
              <div className="gauge" aria-hidden="true">
                <div
                  className="gauge-fill"
                  data-band={data.band}
                  style={{ width: `${healthPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="metrics">
            <div className="metric">
              <div className="metric-label">Leverage</div>
              <div className="metric-value">{fmtNum(data.leverage)}x</div>
            </div>
            <div className="metric">
              <div className="metric-label">Total collateral</div>
              <div className="metric-value">{fmtUsd(data.totalCollateralUsdc)}</div>
            </div>
            <div className="metric">
              <div className="metric-label">Maintenance margin</div>
              <div className="metric-value">{fmtUsd(data.maintenanceMarginUsdc)}</div>
            </div>
            <div className="metric">
              <div className="metric-label">Free collateral</div>
              <div className="metric-value">{fmtUsd(data.freeCollateralUsdc)}</div>
            </div>
            <div className="metric">
              <div className="metric-label">Unrealized PnL</div>
              <div className={`metric-value ${data.unrealizedPnlUsdc < 0 ? "neg" : "pos"}`}>
                {fmtUsd(data.unrealizedPnlUsdc)}
              </div>
            </div>
            <div className="metric">
              <div className="metric-label">Initial margin req.</div>
              <div className="metric-value">{fmtUsd(data.initialMarginUsdc)}</div>
            </div>
          </div>

          {data.positions.length > 0 && (
            <div className="positions">
              <h2>Open positions</h2>
              <table>
                <thead>
                  <tr>
                    <th>Market</th>
                    <th>Side</th>
                    <th>Size</th>
                    <th>Entry</th>
                    <th>Price now</th>
                    <th>Liq. price*</th>
                    <th>Distance</th>
                    <th>PnL</th>
                  </tr>
                </thead>
                <tbody>
                  {data.positions.map((p) => (
                    <tr key={p.marketIndex}>
                      <td>{p.symbol}</td>
                      <td className={p.direction === "long" ? "pos" : "neg"}>{p.direction.toUpperCase()}</td>
                      <td>
                        {fmtNum(Math.abs(p.baseSize), 4)} ({fmtUsd(p.notionalUsdc)})
                      </td>
                      <td>${fmtNum(p.entryPrice)}</td>
                      <td>${fmtNum(p.oraclePrice)}</td>
                      <td>{p.liqPrice > 0 ? `$${fmtNum(p.liqPrice)}` : "—"}</td>
                      <td className={p.liqPrice > 0 ? (p.liqDistancePct < 10 ? "neg" : "") : "pos"}>
                        {p.liqPrice > 0 ? `${fmtNum(p.liqDistancePct, 1)}%` : "Safe"}
                      </td>
                      <td className={p.unrealizedPnlUsdc < 0 ? "neg" : "pos"}>{fmtUsd(p.unrealizedPnlUsdc)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="footnote">
                * Liquidation prices are estimates from the Drift SDK — the exact
                liquidation price also depends on funding and price moves. Positions
                marked “Safe” have no liquidation price at any price ≥ $0 with
                current collateral. Health is read live from devnet for subaccount 0.
              </p>
              {data.positions.some((p) => p.symbol.includes("PREDICT")) && (
                <p className="predict-note">
                  Prediction market included — Liq Radar reads perps and prediction
                  markets alike.
                </p>
              )}
            </div>
          )}

          <p className="meta">
            Account <code>{data.userAccount}</code> · subaccount {data.subAccountId} · checked{" "}
            {new Date(data.checkedAt).toLocaleTimeString()} · Solana devnet
          </p>
        </section>
      )}

      {status.kind === "idle" && (
        <section className="panel how">
          <h2>How it works</h2>
          <ol>
            <li>
              <strong>1 move:</strong> paste a Drift wallet address — the verdict appears on its own.
            </li>
            <li>
              Health 0–100 comes straight from Drift on devnet: collateral, margins, leverage and
              open positions, read live — no wallet connect, no signature, no funds.
            </li>
            <li>
              Liquidation at 0. Below 20 is danger. The table shows, per position, the price at
              which that position liquidates.
            </li>
          </ol>
        </section>
      )}
    </div>
  );
}
