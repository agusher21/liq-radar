// Fetch perpPositions slice (offset 424, len 768) for all User accounts; list those with open positions.
const { Connection, PublicKey } = require('@solana/web3.js');
const crypto = require('crypto');
const bs58 = require('bs58');
const fs = require('fs');
(async () => {
  const connection = new Connection('https://api.devnet.solana.com', { commitment: 'confirmed' });
  const programId = new PublicKey('dRiftyHA39MWEi3m9aunc5MzRF1JYuBsbn6VPcn33UH');
  const disc = crypto.createHash('sha256').update('account:User').digest().slice(0, 8);
  const accts = await connection.getProgramAccounts(programId, {
    filters: [{ memcmp: { offset: 0, bytes: bs58.encode(disc) } }],
    dataSlice: { offset: 424, length: 768 },
  });
  console.log('fetched slices:', accts.length);
  const open = [];
  for (const a of accts) {
    const d = a.account.data;
    const positions = [];
    for (let i = 0; i < 8; i++) {
      const base = d.readBigInt64LE(i * 96 + 8);
      const marketIndex = d.readUInt16LE(i * 96 + 92);
      if (base !== 0n) positions.push({ slot: i, marketIndex, baseAssetAmount: base.toString() });
    }
    if (positions.length) open.push({ pubkey: a.pubkey.toBase58(), positions });
  }
  console.log('accounts with open perp positions:', open.length);
  open.slice(0, 40).forEach(o => console.log(' ', o.pubkey, JSON.stringify(o.positions)));
  fs.writeFileSync('/tmp/open-positions.json', JSON.stringify(open, null, 2));
  process.exit(0);
})();
