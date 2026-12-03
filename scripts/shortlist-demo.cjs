// From the 391 open-position User accounts: decode authority + subAccountId, keep subaccount 0,
// prefer SOL-PERP (market 0) positions; output candidates with authority for SDK health checks.
const { Connection, PublicKey } = require('@solana/web3.js');
const fs = require('fs');
(async () => {
  const connection = new Connection('https://api.devnet.solana.com', { commitment: 'confirmed' });
  const open = JSON.parse(fs.readFileSync('/tmp/open-positions.json', 'utf8'));
  const pubkeys = open.map(o => new PublicKey(o.pubkey));
  const out = [];
  for (let i = 0; i < pubkeys.length; i += 100) {
    const batch = pubkeys.slice(i, i + 100);
    const infos = await connection.getMultipleAccountsInfo(batch, { commitment: 'confirmed' });
    infos.forEach((info, j) => {
      if (!info) return;
      const d = info.data;
      const authority = new PublicKey(d.subarray(8, 40)).toBase58();
      const subId = d.readUInt16LE(4346);
      out.push({ user: batch[j].toBase58(), authority, subAccountId: subId, positions: open[i + j].positions });
    });
  }
  const sub0 = out.filter(o => o.subAccountId === 0);
  console.log('total:', out.length, '| subaccount 0:', sub0.length);
  const solPerp = sub0.filter(o => o.positions.some(p => p.marketIndex === 0));
  console.log('sub0 with SOL-PERP position:', solPerp.length);
  // sort by |base| ascending for healthy candidates, descending for risky
  const byAbs = [...solPerp].sort((a, b) => {
    const abs = (o) => Math.max(...o.positions.filter(p => p.marketIndex === 0).map(p => Math.abs(Number(p.baseAssetAmount))));
    return abs(a) - abs(b);
  });
  const picks = [...byAbs.slice(0, 6), ...byAbs.slice(-6)];
  console.log('--- candidates for SDK health check (authority, user, solPerpBase) ---');
  picks.forEach(o => {
    const b = o.positions.filter(p => p.marketIndex === 0).map(p => p.baseAssetAmount).join(',');
    console.log(o.authority, o.user, b);
  });
  fs.writeFileSync('/tmp/demo-candidates.json', JSON.stringify(picks, null, 2));
  process.exit(0);
})();
