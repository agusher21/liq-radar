import type { NextConfig } from "next";

// The Drift SDK + Anchor are CJS. Keep them external on the server so the
// API routes can load the CJS builds via createRequire (see src/lib/drift.ts).
const nextConfig: NextConfig = {
  serverExternalPackages: ["@drift-labs/sdk", "@coral-xyz/anchor", "@solana/web3.js", "@solana/spl-token"],
  // Silence the "multiple lockfiles" workspace-root warning: this app is a
  // standalone app with its own package-lock.json.
  outputFileTracingRoot: __dirname,
};

export default nextConfig;
