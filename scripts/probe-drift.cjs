/* Probe: SOL-PERP margin ratios + oracle price + faucet config on devnet.
 * Read-only. Usage: node scripts/probe-drift.mjs */
const { Connection, PublicKey, Keypair } = require('@solana/web3.js');
const {
  DriftClient, BulkAccountLoader, Wallet, initialize, convertToNumber,
  PRICE_PRECISION, QUOTE_PRECISION,
} = require('@drift-labs/sdk');

const RPC = 'https://api.devnet.solana.com';
const FAUCET_PROGRAM = new PublicKey('V4v1mQiAdLz4qwckEb45WqHYceYizoib39cDBHSWfaB');

async function main() {
  const cfg = initialize({ env: 'devnet' });
  const connection = new Connection(RPC, { commitment: 'confirmed', confirmTransactionInitialTimeout: 90_000 });
  const loader = new BulkAccountLoader(connection, 'confirmed', 1000);
  const driftClient = new DriftClient({
    connection,
    wallet: new Wallet(Keypair.generate()),
    env: 'devnet',
    programID: new PublicKey(cfg.DRIFT_PROGRAM_ID),
    accountSubscription: { type: 'polling', accountLoader: loader },
  });
  await driftClient.subscribe();
  await driftClient.fetchAccounts();

  const sol = driftClient.getPerpMarketAccount(0);
  console.log('SOL-PERP market 0:');
  console.log('  marginRatioInitial :', sol.marginRatioInitial);
  console.log('  marginRatioMaintenance:', sol.marginRatioMaintenance);
  console.log('  quoteSpotMarketIndex:', sol.quoteSpotMarketIndex);
  const oracle = driftClient.getOracleDataForPerpMarket(0);
  console.log('  oracle price $:', convertToNumber(oracle.price, PRICE_PRECISION));
  console.log('  oracle slot:', oracle.slot?.toString());

  // Bot wallet SOL balance (funding source for demo accounts)
  const botWallet = new PublicKey('AFuPAt7B2RTxQSns4Kaw4VnmjHdrD2EqsJpwkQzUTgkm');
  console.log('bot wallet SOL:', (await connection.getBalance(botWallet)) / 1e9);

  // Faucet config for devnet USDC
  const { TokenFaucet } = require('@drift-labs/sdk');
  const faucet = new TokenFaucet(connection, new Wallet(Keypair.generate()), FAUCET_PROGRAM, new PublicKey(cfg.USDC_MINT_ADDRESS));
  try {
    const [configPubkey] = await faucet.getFaucetConfigPublicKeyAndNonce();
    const info = await connection.getAccountInfo(configPubkey);
    console.log('faucet config:', configPubkey.toBase58(), 'exists:', info !== null);
    if (info) {
      const state = await faucet.fetchState();
      console.log('faucet mint authority:', state.mintAuthority?.toBase58?.() ?? state.mintAuthority);
    }
  } catch (e) {
    console.log('faucet check FAILED:', e.message);
  }

  await driftClient.unsubscribe();
  loader.stopPolling();
  process.exit(0);
}
main().catch((e) => { console.error('PROBE FAILED:', e.message); process.exit(1); });
