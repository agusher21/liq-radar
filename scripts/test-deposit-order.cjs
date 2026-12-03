/* Simulate the deposit ix with different remaining-account orders.
 * Hypothesis: the deployed devnet program's load_maps loads spot markets
 * BEFORE oracles (older/newer than SDK 2.156.0), so the SDK's
 * [oracle, spot] order makes SpotMarketMap::load stop at the oracle.
 * Read-only simulation — nothing is sent. Usage: node scripts/test-deposit-order.cjs */
const fs = require('fs');
const path = require('path');
const { Connection, PublicKey, Keypair, Transaction, TransactionInstruction } = require('@solana/web3.js');
const { DriftClient, BulkAccountLoader, Wallet, TokenFaucet, initialize, BN, QUOTE_PRECISION } = require('@drift-labs/sdk');
const { getAssociatedTokenAddress } = require('@solana/spl-token');

(async () => {
  const cfg = initialize({ env: 'devnet' });
  const connection = new Connection('https://api.devnet.solana.com', { commitment: 'confirmed' });
  const kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'demo-accounts', 'healthy.json'), 'utf8'))));
  const loader = new BulkAccountLoader(connection, 'confirmed', 1000);
  const dc = new DriftClient({ connection, wallet: new Wallet(kp), env: 'devnet', programID: new PublicKey(cfg.DRIFT_PROGRAM_ID), accountSubscription: { type: 'polling', accountLoader: loader } });
  await dc.subscribe();
  await dc.fetchAccounts();
  const ata = await getAssociatedTokenAddress(new PublicKey(cfg.USDC_MINT_ADDRESS), kp.publicKey);
  const ix = await dc.getDepositInstruction(new BN(500).mul(QUOTE_PRECISION), 0, ata, 0, false, true);
  const named = ix.keys.slice(0, 7);
  const remaining = ix.keys.slice(7);
  console.log('named:', named.map(k => k.pubkey.toBase58().slice(0, 8)).join(' '));
  console.log('remaining (SDK order):', remaining.map(k => `${k.pubkey.toBase58().slice(0, 8)}${k.isWritable ? '(w)' : ''}`).join(' '));

  const blockhash = (await connection.getLatestBlockhash('confirmed')).blockhash;
  async function sim(label, keys) {
    const tx = new Transaction();
    tx.add(new TransactionInstruction({ programId: ix.programId, keys, data: ix.data }));
    tx.feePayer = kp.publicKey;
    tx.recentBlockhash = blockhash;
    tx.sign(kp);
    const res = await connection.simulateTransaction(tx, [kp], { commitment: 'confirmed' });
    const err = res.value.err;
    console.log(`\n${label}: ${err ? 'FAIL ' + JSON.stringify(err) : 'SUCCESS'}`);
    if (err) {
      const logs = res.value.logs || [];
      console.log('  logs:', logs.filter(l => l.includes('Could not') || l.includes('Error') || l.includes('Deposit')).join(' | '));
    }
    return !err;
  }

  await sim('A: SDK order [oracle, spot]', [...named, ...remaining]);
  await sim('B: spot-first [spot, oracle]', [...named, ...remaining].slice(0, 7).concat([remaining[1], remaining[0]]));
  await sim('C: spot only (no oracle)', [...named, remaining[1]]);
  await dc.unsubscribe(); loader.stopPolling(); process.exit(0);
})().catch((e) => { console.error("ERR", e.stack || e.message); process.exit(1); });
