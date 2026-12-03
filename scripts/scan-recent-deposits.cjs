// Check recent Drift devnet program txs: any successful Deposit in the last N?
const { Connection, PublicKey } = require('@solana/web3.js');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const connection = new Connection('https://api.devnet.solana.com', { commitment: 'confirmed' });
  const programId = new PublicKey('dRiftyHA39MWEi3m9aunc5MzRF1JYuBsbn6VPcn33UH');
  const sigs = await connection.getSignaturesForAddress(programId, { limit: 40 });
  console.log('recent program txs:', sigs.length);
  let deposits = 0, depositOk = 0, depositFail = 0, other = 0;
  for (const s of sigs) {
    try {
      const tx = await connection.getParsedTransaction(s.signature, { commitment: 'confirmed', maxSupportedTransactionVersion: 0 });
      await sleep(120);
      if (!tx || !tx.meta) continue;
      const logs = (tx.meta.logMessages || []).join('\n');
      if (logs.includes('Instruction: Deposit')) {
        deposits++;
        if (tx.meta.err) { depositFail++; console.log('  DEPOSIT FAIL', s.signature.slice(0, 20), JSON.stringify(tx.meta.err).slice(0, 120)); }
        else { depositOk++; console.log('  DEPOSIT OK  ', s.signature.slice(0, 20), 'slot', s.slot); }
      } else other++;
    } catch (e) { console.log('  tx fetch err', e.message.slice(0, 60)); }
  }
  console.log(`summary: deposits=${deposits} ok=${depositOk} fail=${depositFail} other=${other}`);
  process.exit(0);
})();
