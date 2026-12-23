// Writes miner/chain/<slug>.yaml for every Takar chain miner from one spec, so the seven YAMLs
// cannot drift apart. Run after changing a spec, commit, then pin the commit in register-chain-miners.
//   node scripts/chain-miner-yamls.mjs
import { mkdirSync, writeFileSync } from "node:fs";

const BASE = "https://takar-telegraph.vercel.app";
const REPO = "https://github.com/PugarHuda/takar";
const COMMON = "Every value is read from the chain itself at one block (or the finalized beacon state), never from a model or a third-party data API (only the contract address of a token symbol we do not list comes from a token list); every answer names the block and the node it was read from. A value that cannot be established is an error (HTTP 400/422/503), never a guess.";

// name, slug, intent, q (route), description, required/optional params {name: [type, description]}, output field -> path
export const SPEC = [
  { slug: "takar-gas", q: "gas", intent: "GAS_PRICE_GENERAL", name: "Takar Gas (chain read)",
    what: "Current gas price on Ethereum, Base, Arbitrum, Optimism, Polygon or BNB Chain from the chain's own node (eth_gasPrice and the latest block's base fee), and what a plain native transfer costs in USD at the Chainlink price.",
    required: { chain: ["string", "Network: ethereum, base, arbitrum, optimism, polygon or bnb (chain names and ids such as 'Arbitrum One' or 8453 are accepted)."] },
    output: { chain: "chain", gas_price_gwei: "gas_price_gwei", transfer_fee_usd: "transfer_fee_usd", as_of: "as_of" } },
  { slug: "takar-tx", q: "tx", intent: "ONCHAIN_TX_LOOKUP_GENERAL", name: "Takar Tx Lookup (chain read)",
    what: "Status, sender, recipient, block, value, gas used and confirmations of one transaction hash, read from the chain's node (archive node for old transactions). status is confirmed, reverted, pending or not_found (the hash is on none of the chains read); the finer outcome (success, failed, or unknown for pre-Byzantium receipts, which carry no status) is in outcome.",
    required: { tx_hash: ["string", "The 0x-prefixed 32-byte transaction hash."] },
    optional: { chain: ["string", "Network the transaction is on: ethereum, base, arbitrum, optimism, polygon or bnb. Omit to search all six."] },
    output: { tx_hash: "tx_hash", status: "status", from: "from", to: "to", block_number: "block_number", value_eth: "value_eth" } },
  { slug: "takar-balance", q: "balance", intent: "WALLET_BALANCE_CHECK_GENERAL", name: "Takar Wallet Balance (chain read)",
    what: "Current native or ERC-20 balance of one address or ENS name on Ethereum, Base, Arbitrum, Optimism, Polygon or BNB Chain, read with eth_getBalance or balanceOf at the latest block. ENS names are resolved on Ethereum.",
    required: { address: ["string", "0x address or ENS name (for example vitalik.eth)."], chain: ["string", "Network: ethereum, base, arbitrum, optimism, polygon or bnb."] },
    optional: { token: ["string", "Token symbol (USDC, USDT, WETH, SHIB, ...) or contract address. Empty or the native symbol for the native coin."] },
    output: { address: "address", chain: "chain", balance: "balance", token_symbol: "token_symbol", as_of: "as_of" } },
  { slug: "takar-archive", q: "metric", intent: "ONCHAIN_METRIC_VERIFY_GENERAL", name: "Takar Archive Metric (chain read)",
    what: "An address's native balance (in gwei) and transaction count (nonce) at a stated past block on Ethereum, Arbitrum, Polygon or Base, read from an archive node.",
    required: { address: ["string", "0x address or ENS name (for example vitalik.eth)."], block: ["string", "Block number, for example 23000000."], chain: ["string", "Network: ethereum, arbitrum, polygon or base."] },
    optional: { metric: ["string", "balance, tx_count, or empty for both."] },
    output: { balance_gwei: "balance_gwei", address: "address", block: "block", chain: "chain", tx_count: "tx_count" } },
  { slug: "takar-validator", q: "validator", intent: "VALIDATOR_PERFORMANCE_VERIFY_GENERAL", name: "Takar Validator (beacon read)",
    what: "An Ethereum validator's effective balance (gwei), balance, status and slashing flag from the finalized beacon state, read by state root. Consolidated (EIP-7251) validators above 32 ETH are reported at their real balance.",
    required: { validator_index: ["integer", "Beacon chain validator index, for example 1228."] },
    output: { effective_balance: "effective_balance" } },
  { slug: "takar-supply", q: "supply", intent: "TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL", name: "Takar Token Supply (chain read)",
    what: "A token's total supply in whole tokens (decimals applied) from its contract's totalSupply() at one block, or summed across every chain the issuer deploys on (USDC, USDT, PYUSD, including Solana). A symbol we do not list is looked up in the Uniswap default token list for its chain (the supply is still read from the contract); a contract whose symbol is not the token asked for is refused.",
    required: { token: ["string", "Token symbol or contract, optionally with its chain or 'across all chains', for example 'USDT on Ethereum (0xdAC1...)' or 'PYUSD total supply across all chains'."] },
    output: { total_supply: "total_supply" } },
  { slug: "takar-depth", q: "depth", intent: "LIQUIDITY_DEPTH_VERIFY_GENERAL", name: "Takar Pool Depth (chain read)",
    what: "The USD value of a DEX pool's own token balances at one block, each token priced from Chainlink (stablecoins at $1). Takes a pool address or a pair such as WETH/USDC; for a pair it finds the Uniswap v3 pools and answers for the deepest fee tier.",
    required: { pool: ["string", "Pool contract address, or a pair such as 'WETH/USDC' or 'WETH/USDC 0.05%'."] },
    optional: { chain: ["string", "Network: ethereum, base, arbitrum, optimism, polygon or bnb. Default ethereum."] },
    output: { liquidity_usd: "liquidity_usd" } },
];

const q = (s) => JSON.stringify(s); // YAML accepts JSON strings
const fold = (s, ind) => `>-\n${s.match(/.{1,78}(\s|$)/g).map((l) => ind + l.trim()).join("\n")}`;
const params = (group, ps, ind) => Object.keys(ps ?? {}).length ? `${ind}${group}:\n` + Object.entries(ps).map(([n, [t, d]]) => `${ind}  - name: ${n}\n${ind}    type: ${t}\n${ind}    intents: ["*"]\n${ind}    description: ${q(d)}`).join("\n") + "\n" : "";

// Answer field types as the API returns them (checked against production 22 Dec). `to` is null for a
// contract creation.
const OUT_TYPE = { chain: "string", as_of: "string", tx_hash: "string", status: "string", from: "string", to: ["string", "null"], address: "string", token_symbol: "string", block_number: "integer", block: "integer", tx_count: "integer" };
const outType = (f) => OUT_TYPE[f] ?? "number";
// The node now requires input_schema and output_schema at the top level (rejection of 7005-7011:
// "(root): input_schema is required ... output_schema is required"), although the docs still call them optional.
const schemas = (m) => {
  const props = (ps) => Object.entries(ps ?? {}).map(([n, [t, d]]) => `    ${n}:\n      type: ${t}\n      description: ${q(d)}`);
  return `input_schema:
  type: object
  required: [${Object.keys(m.required).join(", ")}]
  properties:
${[...props(m.required), ...props(m.optional)].join("\n")}
output_schema:
  type: object
  properties:
${Object.keys(m.output).map((f) => `    ${f}: { type: ${JSON.stringify(outType(f))} }`).join("\n")}
    source: { type: string, description: "The node the value was read from and the block." }
    error: { type: string, description: "Present instead of an answer when the value cannot be established." }
`;
};

export function yaml(m) {
  const all = { ...m.required, ...m.optional };
  return `version: "1"
kind: miner
slug: ${m.slug}
protocol: generic
name: ${q(m.name)}
description: ${fold(`${m.what} ${COMMON}`, "  ")}
base_url: ${BASE}
rate_limit_per_sec: 5
cache_ttl_sec: ${m.q === "metric" ? 3600 : 30}
circuit_threshold: 5
circuit_cooldown_seconds: 60
docs:
  repository: ${REPO}
errors:
  message_path: error
endpoints:
  - path: /${m.q}
    external_path: /api/chain/${m.q}
    method: POST
    description: ${fold(m.what, "      ")}
    intents: [${m.intent}]
    params:
      body:
${params("required", m.required, "        ")}${params("optional", m.optional, "        ")}${schemas(m)}intent_mapping:
  ${m.intent}:
    endpoint: /${m.q}
    input:
${Object.keys(all).map((n) => `      ${n}: { from: ${n} }`).join("\n")}
    output:
${Object.entries(m.output).map(([f, p]) => `      ${f}: { path: ${p} }`).join("\n")}
semantics:
  supported_intents:
    - ${m.intent}
`;
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, "/")}` || process.argv[1]?.endsWith("chain-miner-yamls.mjs")) {
  mkdirSync("miner/chain", { recursive: true });
  for (const m of SPEC) writeFileSync(`miner/chain/${m.slug}.yaml`, yaml(m));
  console.log(SPEC.map((m) => `miner/chain/${m.slug}.yaml  ${m.intent}`).join("\n"));
}
