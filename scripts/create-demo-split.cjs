/* Split demo-account creation: mint, init, deposit, trade as SEPARATE txs.
 * (The combined initializeUserAccountForDevnet tx failed simulation with
 * SpotMarketNotFound 6087 — isolating which step breaks.)
 * Resumable: skips steps already done (checks ATA balance, user existence).
 * Usage: node scripts/create-demo-split.cjs [healthy|risky]
 */
const fs = require('fs');
const path = require('path');
const { Connection, PublicKey, Keypair } = require('@solana/web3.js');
const {
  DriftClient, BulkAccountLoader, Wallet, TokenFaucet, initialize, convertToNumber,
  BN, BASE_PRECISION, QUOTE_PRECISION, PRICE_PRECISION, PositionDirection,
} = require('@drift-labs/sdk');
const { getAssociatedTokenAddress } = require('@solana/spl-token');

const RPC = 'https://api.devnet.solana.com';
const FAUCET_PROGRAM_ID = 'V4v1mQiAdLz4qwckEb45WqHYceYizoib39cDBHSWfaB';

function sigFromError(e) {
  const m = String(e?.message ?? e).match(/[1-9A-HJ-NP-Za-km-z]{87,88}/);
  return m ? m[0] : null;
}
async function pollSig(connection, sig, timeoutMs = 120_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const st = await connection.getSignatureStatus(sig, { searchTransactionHistory: true });
    const v = st?.value;
    if (v?.confirmationStatus === 'confirmed' || v?.confirmationStatus === 'finalized') {
      if (v.err) throw new Error(`tx ${sig} failed on-chain: ${JSON.stringify(v.err)}`);
      return true;
    }
    await new Promise((r) => setTimeout(r, 5000));
  }
  return false;
}
async function sendWithVerify(connection, label, fn) {
  try {
    const res = await fn();
    console.log(`  ${label}: ok`);
    return res;
  } catch (e) {
    const sig = sigFromError(e);
    if (sig) {
      console.log(`  ${label}: timeout, verifying ${sig}…`);
      if (await pollSig(connection, sig)) {
        console.log(`  ${label}: LANDED despite timeout`);
        return sig;
      }
      throw new Error(`${label}: tx ${sig} not confirmed after 120s`);
    }
    throw e;
  }
}

async function main() {
  const name = process.argv[2] || 'healthy';
  const plan = name === 'risky'
    ? { name: 'risky', depositUsdc: 100, longSol: 20 }
    : { name: 'healthy', depositUsdc: 500, longSol: 2 };
  const connection = new Connection(RPC, { commitment: 'confirmed', confirmTransactionInitialTimeout: 90_000 });
  const cfg = initialize({ env: 'devnet' });
  const kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'demo-accounts', `${name}.json`), 'utf8'))));
  console.log(`${name}: ${kp.publicKey.toBase58()} SOL:`, (await connection.getBalance(kp.publicKey)) / 1e9);

  const loader = new BulkAccountLoader(connection, 'confirmed', 1000);
  const dc = new DriftClient({ connection, wallet: new Wallet(kp), env: 'devnet', programID: new PublicKey(cfg.DRIFT_PROGRAM_ID), accountSubscription: { type: 'polling', accountLoader: loader } });
  await dc.subscribe();
  await dc.fetchAccounts();
  const faucet = new TokenFaucet(connection, new Wallet(kp), new PublicKey(FAUCET_PROGRAM_ID), new PublicKey(cfg.USDC_MINT_ADDRESS));
  const ata = await getAssociatedTokenAddress(new PublicKey(cfg.USDC_MINT_ADDRESS), kp.publicKey);

  // Step 1: mint USDC to ATA (if balance < deposit).
  const ataInfo = await connection.getTokenAccountBalance(ata).catch(() => null);
  const bal = ataInfo?.value?.uiAmount ?? 0;
  console.log('  ATA USDC balance:', bal);
  if (bal < plan.depositUsdc) {
    await sendWithVerify(connection, 'faucet mint', () =>
      faucet.createAssociatedTokenAccountAndMintTo(kp.publicKey, new BN(plan.depositUsdc).mul(QUOTE_PRECISION)));
    console.log('  ATA USDC now:', (await connection.getTokenAccountBalance(ata)).value.uiAmount);
  }

  // Step 2: init user account (if missing).
  await dc.addUser(0);
  const user = dc.getUser(0);
  const exists = await user.exists().catch(() => false);
  console.log('  Drift user exists:', exists);
  if (!exists) {
    await sendWithVerify(connection, 'init user', () => dc.initializeUserAccount(0));
  }

  // Step 3: deposit.
  await dc.fetchAccounts();
  await sendWithVerify(connection, 'deposit', () =>
    dc.deposit(new BN(plan.depositUsdc).mul(QUOTE_PRECISION), 0, ata, 0, false));
  await dc.fetchAccounts();
  console.log('  collateral after deposit: $', convertToNumber(dc.getUser(0).getTotalCollateral(), QUOTE_PRECISION).toFixed(2));

  // Step 4: open long.
  const oraclePrice = convertToNumber(dc.getOracleDataForPerpMarket(0).price, PRICE_PRECISION);
  const limitPrice = new BN(Math.round(oraclePrice * 1.02 * 1e6));
  console.log(`  oracle SOL $${oraclePrice.toFixed(2)} — limit $${(oraclePrice * 1.02).toFixed(2)}`);
  await sendWithVerify(connection, 'open long', () =>
    dc.openPosition(PositionDirection.LONG, new BN(plan.longSol).mul(BASE_PRECISION), 0, limitPrice));
  await dc.fetchAccounts();
  const u = dc.getUser(0);
  const pos = u.getPerpPosition(0);
  console.log(`  VERIFIED: health=${u.getHealth()} leverage=${convertToNumber(u.getLeverage(), 10000).toFixed(2)}x collateral=$${convertToNumber(u.getTotalCollateral(), QUOTE_PRECISION).toFixed(2)} base=${pos ? convertToNumber(pos.baseAssetAmount, BASE_PRECISION) : 0} SOL`);
  await dc.unsubscribe(); loader.stopPolling(); process.exit(0);
}
main().catch((e) => { console.error('FAILED:', e.message?.slice(0, 2000)); process.exit(1); });
