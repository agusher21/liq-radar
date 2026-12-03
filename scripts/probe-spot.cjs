const { Connection, PublicKey, Keypair } = require('@solana/web3.js');
const { DriftClient, BulkAccountLoader, Wallet, initialize } = require('@drift-labs/sdk');
(async () => {
  const cfg = initialize({ env: 'devnet' });
  console.log('devnet spot markets in config:', JSON.stringify(cfg.SPOT_MARKETS.map(m => ({ i: m.marketIndex, s: m.symbol, mint: String(m.mint).slice(0,8) }))));
  const connection = new Connection('https://api.devnet.solana.com', { commitment: 'confirmed' });
  const loader = new BulkAccountLoader(connection, 'confirmed', 1000);
  const dc = new DriftClient({ connection, wallet: new Wallet(Keypair.generate()), env: 'devnet', programID: new PublicKey(cfg.DRIFT_PROGRAM_ID), accountSubscription: { type: 'polling', accountLoader: loader } });
  await dc.subscribe();
  await dc.fetchAccounts();
  console.log('loaded spot markets:', dc.getSpotMarketAccounts().map(m => m.marketIndex));
  console.log('spot 0:', dc.getSpotMarketAccount(0) ? 'present, mint=' + dc.getSpotMarketAccount(0).mint.toBase58().slice(0,12) : 'MISSING');
  console.log('loaded perp markets:', dc.getPerpMarketAccounts().map(m => m.marketIndex).slice(0, 10), '... total', dc.getPerpMarketAccounts().length);
  await dc.unsubscribe(); loader.stopPolling(); process.exit(0);
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
