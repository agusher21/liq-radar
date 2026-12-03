/* Create the 2 Liq Radar demo accounts on Drift devnet.
 *
 * - healthy: deposits $500 USDC, longs 2 SOL  -> health ~98, leverage ~0.4x
 * - risky:   deposits $100 USDC, longs 20 SOL -> health ~28, leverage ~18x
 *
 * Funding: 0.1 SOL each transferred from the pm-AMM bot wallet (Toni's own
 * devnet wallet, 0.86 SOL — RPC airdrop is 410 Gone on api.devnet.solana.com).
 * USDC comes from the Drift token faucet program on devnet (mint + init +
 * deposit in ONE tx via initializeUserAccountForDevnet).
 *
 * Tx confirmation: the VM egress proxy kills wss:// (EPROTO), so any
 * sendAndConfirm-style call can throw TransactionExpiredTimeoutError even
 * though the tx landed (INTEGRATION_SPEC §9 lessons 2+7). Every send goes
 * through sendWithVerify(): on timeout, extract the signature and poll
 * getSignatureStatus (HTTP) up to 120 s before deciding it failed.
 *
 * Keypairs are saved to demo-accounts/*.json (mode 600, gitignored).
 * DEVNET ONLY — no real funds anywhere in this script.
 *
 * Usage: node scripts/create-demo-accounts.mjs
 */
const fs = require('fs');
const path = require('path');
const { Connection, PublicKey, Keypair, SystemProgram, Transaction } = require('@solana/web3.js');
const {
  DriftClient, BulkAccountLoader, Wallet, TokenFaucet, initialize, convertToNumber,
  BN, BASE_PRECISION, QUOTE_PRECISION, PRICE_PRECISION,
  OrderType, PositionDirection,
} = require('@drift-labs/sdk');

const RPC = 'https://api.devnet.solana.com';
const FAUCET_PROGRAM_ID = 'V4v1mQiAdLz4qwckEb45WqHYceYizoib39cDBHSWfaB';
const BOT_WALLET_PATH = path.join(process.env.HOME, 'workspace/solana-pmamm-bot/data/bot-wallet.json');
const OUT_DIR = path.join(__dirname, '..', 'demo-accounts');
const LOG_PATH = path.join(OUT_DIR, 'receipts.log');

const PLANS = [
  { name: 'healthy', depositUsdc: 500, longSol: 2 },
  { name: 'risky', depositUsdc: 100, longSol: 20 },
];

function log(line) {
  fs.appendFileSync(LOG_PATH, `${new Date().toISOString()} ${line}\n`);
  console.log(line);
}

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

/** Run an SDK call that sends a tx; on timeout-error, verify on-chain first. */
async function sendWithVerify(connection, label, fn) {
  try {
    const res = await fn();
    log(`  ${label}: sent ok (${JSON.stringify(res)?.slice(0, 120)})`);
    return res;
  } catch (e) {
    const sig = sigFromError(e);
    if (sig) {
      log(`  ${label}: confirm timed out (${e.message.slice(0, 80)}…) — verifying ${sig}…`);
      if (await pollSig(connection, sig)) {
        log(`  ${label}: tx LANDED on-chain despite timeout (sig ${sig})`);
        return sig;
      }
      throw new Error(`${label}: tx ${sig} not confirmed after 120s — ${e.message}`);
    }
    throw e;
  }
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(LOG_PATH, '');
  const connection = new Connection(RPC, { commitment: 'confirmed', confirmTransactionInitialTimeout: 90_000 });
  const cfg = initialize({ env: 'devnet' });

  const botSecret = JSON.parse(fs.readFileSync(BOT_WALLET_PATH, 'utf8'));
  const botKeypair = Keypair.fromSecretKey(Uint8Array.from(botSecret));
  console.log('bot wallet:', botKeypair.publicKey.toBase58(), 'SOL:', (await connection.getBalance(botKeypair.publicKey)) / 1e9);

  const results = {};
  for (const plan of PLANS) {
    console.log(`\n=== ${plan.name}: deposit $${plan.depositUsdc}, long ${plan.longSol} SOL ===`);
    const kp = Keypair.generate();
    const kpPath = path.join(OUT_DIR, `${plan.name}.json`);
    fs.writeFileSync(kpPath, JSON.stringify(Array.from(kp.secretKey)));
    fs.chmodSync(kpPath, 0o600);
    console.log('  keypair:', kp.publicKey.toBase58(), '->', kpPath);

    // 1. Fund 0.1 SOL from the bot wallet (rent + fees).
    const fundTx = new Transaction().add(
      SystemProgram.transfer({ fromPubkey: botKeypair.publicKey, toPubkey: kp.publicKey, lamports: 100_000_000 })
    );
    fundTx.feePayer = botKeypair.publicKey;
    fundTx.recentBlockhash = (await connection.getLatestBlockhash('confirmed')).blockhash;
    fundTx.sign(botKeypair);
    const fundSig = await connection.sendRawTransaction(fundTx.serialize());
    if (!(await pollSig(connection, fundSig))) throw new Error(`${plan.name}: SOL funding tx not confirmed`);
    log(`  funded 0.1 SOL (sig ${fundSig})`);

    // 2. Drift client for this wallet (polling only — no websocket).
    const loader = new BulkAccountLoader(connection, 'confirmed', 1000);
    const driftClient = new DriftClient({
      connection,
      wallet: new Wallet(kp),
      env: 'devnet',
      programID: new PublicKey(cfg.DRIFT_PROGRAM_ID),
      accountSubscription: { type: 'polling', accountLoader: loader },
    });
    await driftClient.subscribe();
    await driftClient.fetchAccounts();

    const faucet = new TokenFaucet(connection, new Wallet(kp), new PublicKey(FAUCET_PROGRAM_ID), new PublicKey(cfg.USDC_MINT_ADDRESS));

    // 3. Mint USDC + init user account + deposit, one tx.
    const deposit = new BN(plan.depositUsdc).mul(QUOTE_PRECISION);
    await sendWithVerify(connection, 'init+deposit', () =>
      driftClient.initializeUserAccountForDevnet(0, `liq-${plan.name}`, 0, faucet, deposit)
    );

    // 4. Open the long (place-and-take market order, limit = oracle * 1.02).
    const oraclePrice = convertToNumber(driftClient.getOracleDataForPerpMarket(0).price, PRICE_PRECISION);
    const limitPrice = new BN(Math.round(oraclePrice * 1.02 * 1e6));
    console.log(`  oracle SOL $${oraclePrice.toFixed(2)} — limit $${(oraclePrice * 1.02).toFixed(2)}`);
    await sendWithVerify(connection, 'open long', () =>
      driftClient.openPosition(PositionDirection.LONG, new BN(plan.longSol).mul(BASE_PRECISION), 0, limitPrice)
    );

    // 5. Read back health to verify.
    await driftClient.fetchAccounts();
    const user = driftClient.getUser(0);
    const ua = user.getUserAccount();
    const pos = user.getPerpPosition(0);
    const health = user.getHealth();
    const lev = convertToNumber(user.getLeverage(), 10000);
    const coll = convertToNumber(user.getTotalCollateral(), QUOTE_PRECISION);
    console.log(`  VERIFIED: health=${health} leverage=${lev.toFixed(2)}x collateral=$${coll.toFixed(2)} base=${pos ? convertToNumber(pos.baseAssetAmount, BASE_PRECISION) : 0} SOL`);
    log(`  ${plan.name}: address=${kp.publicKey.toBase58()} health=${health} leverage=${lev.toFixed(2)} collateral=${coll.toFixed(2)}`);
    results[plan.name] = {
      address: kp.publicKey.toBase58(),
      userAccount: user.userAccountPublicKey.toBase58(),
      health,
      leverage: Number(lev.toFixed(2)),
      collateralUsdc: Number(coll.toFixed(2)),
      depositUsdc: plan.depositUsdc,
      longSol: plan.longSol,
    };

    await driftClient.unsubscribe();
    loader.stopPolling();
  }

  fs.writeFileSync(path.join(OUT_DIR, 'demo-accounts.json'), JSON.stringify(results, null, 2));
  console.log('\nDONE:', JSON.stringify(results, null, 2));
  process.exit(0);
}
main().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
