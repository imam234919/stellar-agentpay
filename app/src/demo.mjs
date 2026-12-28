/**
 * AgentPay Receipt — live Stellar TESTNET demo (no real money).
 *
 * An AI agent pays an API provider per call, escrowed on-chain:
 *  1. Agent + provider testnet accounts are created and funded by Friendbot.
 *  2. Agent locks 1 test XLM in a claimable balance for the provider,
 *     with a time predicate (provider can claim now; agent can reclaim
 *     after the deadline) and the receipt hash in the tx memo.
 *  3. Provider delivers the (simulated) weather-oracle result, the agent
 *     verifies the receipt hash, and the provider claims the escrow.
 *  4. Explorer links are printed for judges to verify.
 *
 * The Soroban contract in ../../contracts/agentpay-receipt implements the
 * same state machine with hash-gated claim; this script is the runnable
 * classic-Stellar version that needs no Rust toolchain.
 */
import * as StellarSdk from "@stellar/stellar-sdk";
import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { makeReceipt, verifyReceipt } from "./receipt.mjs";

const HORIZON = "https://horizon-testnet.stellar.org";
const server = new StellarSdk.Horizon.Server(HORIZON);
const KEYS_FILE = new URL("../.keys.testnet.json", import.meta.url);

async function fund(pub) {
  const r = await fetch(`https://friendbot.stellar.org/?addr=${pub}`, { signal: AbortSignal.timeout(30000) });
  if (!r.ok && r.status !== 400) throw new Error(`friendbot ${r.status}`);
}

function loadOrCreateKeys() {
  if (existsSync(KEYS_FILE)) {
    const k = JSON.parse(readFileSync(KEYS_FILE, "utf8"));
    return {
      agent: StellarSdk.Keypair.fromSecret(k.agent),
      provider: StellarSdk.Keypair.fromSecret(k.provider),
    };
  }
  const agent = StellarSdk.Keypair.random();
  const provider = StellarSdk.Keypair.random();
  // Testnet-only throwaway keys; file is gitignored, never commit.
  writeFileSync(KEYS_FILE, JSON.stringify({ agent: agent.secret(), provider: provider.secret() }, null, 2), { mode: 0o600 });
  return { agent, provider };
}

async function submit(kp, ops, memo) {
  const account = await server.loadAccount(kp.publicKey());
  const tx = new StellarSdk.TransactionBuilder(account, {
    fee: StellarSdk.BASE_FEE,
    networkPassphrase: StellarSdk.Networks.TESTNET,
  });
  for (const op of ops) tx.addOperation(op);
  if (memo) tx.addMemo(StellarSdk.Memo.hash(Buffer.from(memo, "hex")));
  const built = tx.setTimeout(120).build();
  built.sign(kp);
  return server.submitTransaction(built);
}

const { agent, provider } = loadOrCreateKeys();
console.log("agent   ", agent.publicKey());
console.log("provider", provider.publicKey());
await fund(agent.publicKey());
await fund(provider.publicKey());

// Provider delivers first (simulated oracle answer), receipt is hashed.
const { receipt, hash } = makeReceipt({
  job: "weather-oracle:Jakarta",
  provider: provider.publicKey(),
  amountXlm: "1",
  result: { city: "Jakarta", tempC: 31, condition: "partly cloudy" },
});
console.log("receipt hash", hash);
if (!verifyReceipt(receipt, hash)) throw new Error("receipt verify failed");

const deadline = Math.floor(Date.now() / 1000) + 3600;
const claimants = [
  new StellarSdk.Claimant(
    provider.publicKey(),
    StellarSdk.Claimant.predicateBeforeAbsoluteTime(String(deadline)),
  ),
  new StellarSdk.Claimant(
    agent.publicKey(),
    StellarSdk.Claimant.predicateNot(
      StellarSdk.Claimant.predicateBeforeAbsoluteTime(String(deadline)),
    ),
  ),
];

const lock = await submit(agent, [
  StellarSdk.Operation.createClaimableBalance({
    asset: StellarSdk.Asset.native(),
    amount: "1",
    claimants,
  }),
], hash);
console.log("escrow locked tx", lock.hash);
console.log("explorer https://stellar.expert/explorer/testnet/tx/" + lock.hash);

// Find the balance id. Horizon's create_claimable_balance *operation*
// record has no balance_id field (asset/amount/claimants only) — the id
// is on the claimable_balance_created *effect*, and in the result XDR.
async function createdBalanceId(lockTx) {
  const effects = await server.effects().forTransaction(lockTx.hash).limit(200).call();
  const created = effects.records.find((e) => e.type === "claimable_balance_created");
  if (created?.balance_id) return created.balance_id;
  // Fallback: parse CreateClaimableBalanceResult out of the result XDR.
  if (lockTx.result_xdr) {
    const result = StellarSdk.xdr.TransactionResult.fromXDR(lockTx.result_xdr, "base64");
    const inner = result.result().innerResultPair?.();
    const opResults = result.result().results() ?? inner?.result().result().results() ?? [];
    for (const op of opResults) {
      const tr = op.tr?.();
      if (tr?.switch().name !== "createClaimableBalance") continue;
      const balanceId = tr.createClaimableBalanceResult().balanceId?.();
      if (balanceId) return balanceId.toXDR("hex");
    }
  }
  throw new Error(`claimable balance id not found for lock tx ${lockTx.hash}`);
}
const balanceId = await createdBalanceId(lock);
console.log("claimable balance", balanceId);

const claim = await submit(provider, [
  StellarSdk.Operation.claimClaimableBalance({ balanceId }),
], hash);
console.log("provider claimed tx", claim.hash);
console.log("explorer https://stellar.expert/explorer/testnet/tx/" + claim.hash);
console.log("DONE — agent paid provider 1 test XLM against receipt", hash.slice(0, 16) + "…");
