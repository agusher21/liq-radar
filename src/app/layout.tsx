import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Liq Radar — Drift liquidation health, in 1 move",
  description:
    "Paste any Drift wallet address and instantly see if it is about to get liquidated. Solana devnet, read-only — no wallet, no signing, no funds.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <a className="brand" href="/">
            <span className="brand-mark">◎</span> Liq Radar
          </a>
          <span className="net-badge">Solana Devnet · Read-only</span>
        </header>
        <main className="container">{children}</main>
        <footer className="footer">
          <span>Devnet only — no real funds. Health is per-account (subaccount 0).</span>
          <span>
            Data: Drift v2 program <code>dRifty…33UH</code> ·{" "}
            <a href="https://github.com/agusher21/liq-radar">GitHub</a>
          </span>
        </footer>
      </body>
    </html>
  );
}
