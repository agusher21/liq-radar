import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://liq-radar.vercel.app"),
  title: "Liq Radar — Drift liquidation health, in 1 move",
  description:
    "Paste any Drift wallet address and instantly see if it is about to get liquidated. Solana devnet, read-only — no wallet, no signing, no funds.",
  openGraph: {
    title: "Liq Radar — will this wallet get liquidated?",
    description:
      "Paste any Drift wallet address. The verdict appears by itself — 1 move. No wallet connect, no signing, no transaction. Solana devnet, read-only.",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Liq Radar — Drift liquidation health" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Liq Radar — will this wallet get liquidated?",
    description:
      "Paste any Drift wallet address. The verdict appears by itself — 1 move. Solana devnet, read-only.",
    images: ["/og.png"],
  },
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
