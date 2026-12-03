const { Connection, PublicKey } = require('@solana/web3.js');
const anchor = require('@coral-xyz/anchor');
(async () => {
  const connection = new Connection('https://api.devnet.solana.com', { commitment: 'confirmed' });
  const programId = new PublicKey('dRiftyHA39MWEi3m9aunc5MzRF1JYuBsbn6VPcn33UH');
  const provider = new anchor.AnchorProvider(connection, { publicKey: PublicKey.default, signTransaction: async (t) => t, signAllTransactions: async (t) => t }, { commitment: 'confirmed' });
  try {
    const idl = await anchor.Program.fetchIdl(programId, provider);
    console.log('on-chain IDL version:', idl.version, 'name:', idl.name);
    const fs = require('fs');
    fs.writeFileSync('/tmp/drift-onchain-idl.json', JSON.stringify(idl, null, 2));
    const dep = idl.instructions.find(i => i.name === 'deposit');
    console.log('deposit accounts:', dep.accounts.map(a => a.name).join(', '));
    const sm = idl.accounts.find(a => a.name === 'SpotMarket');
    console.log('SpotMarket fields:', sm.type.fields.length, 'first:', sm.type.fields.slice(0, 5).map(f => f.name).join(', '));
  } catch (e) {
    console.log('fetchIdl FAILED:', e.message);
  }
  process.exit(0);
})();
