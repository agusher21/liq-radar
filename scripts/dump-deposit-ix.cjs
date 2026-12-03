/* Dump the deposit instruction built by initializeUserAccountForDevnet
 * for the healthy demo keypair — inspect remaining accounts.
 * Read-only (builds ix, never sends). Usage: node scripts/dump-deposit-ix.cjs */
const fs = require('fs');
const path = require('path');
const { Connection, PublicKey, Keypair } = require('@solana/web3.js');
const { DriftClient, BulkAccountLoader, Wallet, TokenFaucet, initialize, BN, QUOTE_PRECISION } = require('@drift-labs/sdk');

(async () => {
  const cfg = initialize({ env: 'devnet' });
  const connection = new Connection('https://api.devnet.solana.com', { commitment: 'confirmed' });
  const kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'demo-accounts', 'healthy.json'), 'utf8'))));
  const loader = new BulkAccountLoader(connection, 'confirmed', 1000);
  const dc = new DriftClient({ connection, wallet: new Wallet(kp), env: 'devnet', programID: new PublicKey(cfg.DRIFT_PROGRAM_ID), accountSubscription: { type: 'polling', accountLoader: loader } });
  await dc.subscribe();
  await dc.fetchAccounts();
  console.log('spot0 cached:', !!dc.getSpotMarketAccount(0), 'pubkey:', dc.getSpotMarketAccount(0)?.pubkey?.toBase58());
  console.log('spot0 vault:', dc.getSpotMarketAccount(0)?.vault?.toBase58());
  const faucet = new TokenFaucet(connection, new Wallet(kp), new PublicKey('V4v1mQiAdLz4qwckEb45WqHYceYizoib39cDBHSWfaB'), new PublicKey(cfg.USDC_MINT_ADDRESS));
  const [ata] = await faucet.createAssociatedTokenAccountAndMintToInstructions(kp.publicKey, new BN(500).mul(QUOTE_PRECISION));
  const ix = await dc.getDepositInstruction(new BN(500).mul(QUOTE_PRECISION), 0, ata, 0, false, true);
  console.log('deposit ix program:', ix.programId.toBase58());
  console.log('deposit ix keys:');
  ix.keys.forEach((k, i) => console.log(`  [${i}] ${k.pubkey.toBase58()} signer=${k.isSigner} writable=${k.isWritable}`));
  console.log('spot market 0 pubkey (from client):', dc.getSpotMarketAccount(0).pubkey.toBase58());
  await dc.unsubscribe(); loader.stopPolling(); process.exit(0);
})().catch((e) => { console.error('ERR', e); process.exit(1); });
