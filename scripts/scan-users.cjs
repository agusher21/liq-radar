// Scan devnet for existing Drift User accounts with open perp positions (read-only).
// Step 1: count User accounts. Step 2: fetch perpPositions slice, filter nonzero.
const { Connection, PublicKey } = require('@solana/web3.js');
const crypto = require('crypto');
const fs = require('fs');
(async () => {
  const connection = new Connection('https://api.devnet.solana.com', { commitment: 'confirmed' });
  const programId = new PublicKey('dRiftyHA39MWEi3m9aunc5MzRF1JYuBsbn6VPcn33UH');
  const disc = crypto.createHash('sha256').update('account:User').digest().slice(0, 8);
  const b58 = require('bs58');
  const filter = { memcmp: { offset: 0, bytes: b58.encode(disc) } };
  console.log('User discriminator:', b58.encode(disc));
  const keys = await connection.getProgramAccounts(programId, { filters: [filter], dataSlice: { offset: 0, length: 0 } });
  console.log('total User accounts on devnet:', keys.length);
  fs.writeFileSync('/tmp/user-pubkeys.json', JSON.stringify(keys.map(k => k.pubkey.toBase58())));
  process.exit(0);
})();
