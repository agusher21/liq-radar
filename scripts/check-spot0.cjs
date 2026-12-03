const { Connection, PublicKey } = require('@solana/web3.js');
const crypto = require('crypto');
(async () => {
  const connection = new Connection('https://api.devnet.solana.com', { commitment: 'confirmed' });
  const program = new PublicKey('dRiftyHA39MWEi3m9aunc5MzRF1JYuBsbn6VPcn33UH');
  // Derive spot market 0 PDA: seeds ["spot_market", market_index:u16 LE]
  const idx = Buffer.alloc(2); idx.writeUInt16LE(0);
  const [pda] = PublicKey.findProgramAddressSync([Buffer.from('spot_market'), idx], program);
  console.log('derived spot market 0 PDA:', pda.toBase58());
  const acc = await connection.getAccountInfo(pda);
  console.log('account exists:', !!acc, 'len:', acc?.data.length, 'owner:', acc?.owner.toBase58());
  const disc = crypto.createHash('sha256').update('account:SpotMarket').digest().slice(0, 8);
  console.log('expected discriminator:', disc.toString('hex'));
  console.log('actual first 8 bytes :', acc ? acc.data.slice(0, 8).toString('hex') : 'n/a');
  console.log('market_index @684    :', acc ? acc.data.readUInt16LE(684) : 'n/a');
  // Also check the pubkey the SDK reported
  const sdkKey = new PublicKey('6gMq3mRCKf8aP3ttTyYhuijVZ2LGi14oDsBbkgubfLB3');
  console.log('SDK key == derived PDA:', sdkKey.equals(pda));
  process.exit(0);
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
