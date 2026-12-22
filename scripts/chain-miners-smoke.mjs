// Live smoke test of every chain miner, against the chain (no Telegraph, no payment).
//   node scripts/chain-miners-smoke.mjs            in-process
//   node scripts/chain-miners-smoke.mjs <base URL> over HTTP, e.g. https://takar-telegraph.vercel.app
// Each case either answers with the intent's fields or fails with the expected 4xx: both are checked.
import { MINERS, provider } from "../lib/chainminers.mjs";

// A recent transaction to look up: the first one in a block a few minutes old.
const recent = await (async () => { const p = provider("ethereum"); const b = await p.getBlock((await p.getBlockNumber()) - 20); return b.transactions[0]; })();

const BASE = process.argv[2];
const CASES = [
  ["gas", { chain: "ethereum" }, (o) => o.gas_price_gwei > 0 && o.transfer_fee_usd > 0 && o.as_of],
  ["gas", { chain: "Base" }, (o) => o.chain === "base" && o.gas_price_gwei > 0],
  ["gas", { chain: "polygon" }, (o) => o.native === "POL"],
  ["tx", { tx_hash: "0x5c504ed432cb51138bcf09aa5e8a410dd4a1e204ef84bfed1be16dfba1b22060", chain: "ethereum" }, (o) => ["unknown", "success"].includes(o.status) && o.block_number === 46147], // first ETH transfer: pre-Byzantium; "unknown" unless the node computes a status
  ["tx", { tx_hash: recent, chain: "ethereum" }, (o) => ["success", "failed"].includes(o.status) && o.confirmations > 0],
  ["tx", { tx_hash: "0x5c504ed432cb51138bcf09aa5e8a410dd4a1e204ef84bfed1be16dfba1b22060" }, (o) => o.chain === "ethereum"],
  ["tx", { tx_hash: "0x1234" }, 400],
  ["balance", { address: "vitalik.eth", chain: "ethereum", token: "" }, (o) => o.token_symbol === "ETH" && o.balance >= 0 && o.address.startsWith("0xd8dA")],
  ["balance", { address: "0x47ac0Fb4F2D84898e4D9E7b4DaB3C24507a6D503", chain: "ethereum", token: "USDC" }, (o) => o.token_symbol === "USDC" && o.balance >= 0],
  ["balance", { address: "nope", chain: "ethereum" }, 400],
  ["balance", { address: "vitalik.eth", chain: "ethereum", token: "USDC 0x000000000000000000000000000000000000dEaD" }, 422], // a "USDC" that is not USDC
  ["metric", { address: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", block: "23000000", chain: "ethereum", metric: "balance" }, (o) => o.balance_gwei > 0],
  ["metric", { address: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", block: "23000000", chain: "ethereum", metric: "tx count" }, (o) => o.tx_count > 0],
  ["validator", { validator_index: 1228 }, (o) => o.effective_balance > 0 && o.state_root],
  ["validator", { validator_index: "abc" }, 400],
  ["supply", { token: "USDT on Ethereum (0xdAC17F958D2ee523a2206206994597C13D831ec7)" }, (o) => o.token === "USDT" && o.total_supply > 1e9],
  ["supply", { token: "USDC" }, (o) => o.chain === "ethereum" && o.total_supply > 1e9],
  ["supply", { token: "PYUSD total supply across all chains" }, (o) => o.by_chain && o.total_supply > 0],
  ["supply", { token: "USDT on Ethereum (0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48)" }, 422], // that address is USDC
  ["depth", { pool: "WETH/USDC 0.05%", chain: "ethereum" }, (o) => o.liquidity_usd > 1e6 && o.fee_tier === 500],
  ["depth", { pool: "0x88e6A0c2dDD26FEEb64F039a2c41296FcB3f5640", chain: "ethereum" }, (o) => o.liquidity_usd > 1e6],
  ["depth", { pool: "0xCBCdF9626bC03E24f779434178A73a0B4bad62eD", chain: "ethereum" }, (o) => o.pool_verified === true], // WBTC/WETH 0.3%
  ["depth", { pool: "WETH/USDC", chain: "base" }, (o) => o.chain === "base" && o.liquidity_usd > 0],
];

async function call(q, params) {
  if (!BASE) {
    try { return { status: 200, body: await MINERS[q](params) }; } catch (e) { return { status: e.status ?? 503, body: { error: e.message } }; }
  }
  const r = await fetch(`${BASE}/api/chain/${q}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(params) });
  return { status: r.status, body: await r.json() };
}

let bad = 0;
for (const [q, params, want] of CASES) {
  const t0 = Date.now();
  const { status, body } = await call(q, params);
  const ok = typeof want === "number" ? status === want : status === 200 && !!want(body);
  if (!ok) bad++;
  const brief = status === 200 ? JSON.stringify(body).slice(0, 170) : body.error;
  console.log(`${ok ? "ok  " : "FAIL"} ${q.padEnd(9)} ${status} ${String(Date.now() - t0).padStart(5)}ms  ${JSON.stringify(params).slice(0, 60)}\n       ${brief}`);
}
console.log(`\n${CASES.length - bad}/${CASES.length} ok`);
process.exit(bad ? 1 : 0);
