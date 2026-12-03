const { Connection, PublicKey } = require('@solana/web3.js');
const crypto = require('crypto');
(async () => {
  const connection = new Connection('https://api.devnet.solana.com', { commitment: 'confirmed' });
  const oracle = new PublicKey('9VCioxmni2gDLv11qufWzT3RDERhQE4iY5Gf7NTfYyAV');
  const acc = await connection.getAccountInfo(oracle);
  console.log('oracle len:', acc.data.length);
  console.log('oracle disc:', acc.data.slice(0, 8).toString('hex'));
  for (const name of ['PythLazerOracle', 'PrelaunchOracle', 'PythOracle', 'SwitchboardOracle']) {
    const d = crypto.createHash('sha256').update(`account:${name}`).digest().slice(0, 8).toString('hex');
    console.log(`${name}: ${d} ${d === acc.data.slice(0, 8).toString('hex') ? '<== MATCH' : ''}`);
  }
  console.log('oracle data (hex):', acc.data.toString('hex'));
  process.exit(0);
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
