// Takar chain miners: Telegraph intents answered by reading the chain itself, never a model.
// Each answer carries the block (or beacon state root) it was read at and the source, so any
// reviewer can re-read the same value. Anything that cannot be established is an error, not a guess.
//
// One module, one Vercel function (api/chain.js), one YAML and one registration per capability.
import { ethers } from "ethers";
import { RPC as SUPPLY_RPC, TOKENS, supplies, chainKey } from "./supply.mjs";

export const RPC = { ...SUPPLY_RPC };
// Archive reads (ONCHAIN_METRIC_VERIFY at a past block). publicnode refuses historical state on
// ethereum/arbitrum/polygon (403), so these are separate and overridable.
export const ARCHIVE = {
  ethereum: process.env.ARCHIVE_ETHEREUM ?? "https://eth.drpc.org",
  arbitrum: process.env.ARCHIVE_ARBITRUM ?? "https://arbitrum-one.public.blastapi.io", // drpc/arb1/1rpc: "missing trie node" for old blocks
  polygon: process.env.ARCHIVE_POLYGON ?? "https://polygon.drpc.org",
  base: process.env.ARCHIVE_BASE ?? "https://base.drpc.org",
};
export const BEACON = process.env.BEACON ?? "https://ethereum-beacon-api.publicnode.com";
export const EVM = ["ethereum", "base", "arbitrum", "optimism", "polygon", "bnb"];
const NATIVE = { ethereum: "ETH", base: "ETH", arbitrum: "ETH", optimism: "ETH", polygon: "POL", bnb: "BNB" };

// Chainlink USD feeds on Ethereum mainnet; description() is checked on every read, and a stale round is refused.
const FEEDS = {
  ETH: { address: "0x5f4eC3Df9cbd43714FE2740f5E3616155c5b8419", description: "ETH / USD", maxAgeSec: 2 * 3600 },
  POL: { address: "0x7bAC85A8a13A4BcD8abb3eB7d6b4d632c5a57676", description: "MATIC / USD", maxAgeSec: 26 * 3600 },
  BNB: { address: "0x14e613AC84a31f709eadbdF89C6CC390fDc9540A", description: "BNB / USD", maxAgeSec: 26 * 3600 },
  BTC: { address: "0xF4030086522a5bEEa4988F8cA5B36dbC97BeE88c", description: "BTC / USD", maxAgeSec: 2 * 3600 },
};
const STABLE = new Set(["USDC", "USDT", "DAI", "PYUSD", "USDC.E", "USDBC"]);
const PRICE_ALIAS = { WETH: "ETH", WBTC: "BTC", WPOL: "POL", WMATIC: "POL", MATIC: "POL", WBNB: "BNB" };

// Well-known token contracts per chain, for questions that name a symbol instead of an address.
export const KNOWN = {
  ethereum: { WETH: "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2", WBTC: "0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599", DAI: "0x6B175474E89094C44Da98b954EedeAC495271d0F" },
  base: { WETH: "0x4200000000000000000000000000000000000006" },
  arbitrum: { WETH: "0x82aF49447D8a07e3bd95BD0d56f35241523fBab1", WBTC: "0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f" },
  optimism: { WETH: "0x4200000000000000000000000000000000000006" },
  polygon: { WETH: "0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619", WPOL: "0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270" },
  bnb: { WBNB: "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c" },
};
for (const [sym, byChain] of Object.entries(TOKENS)) for (const [c, a] of Object.entries(byChain)) if (c !== "solana") (KNOWN[c] ??= {})[sym] = a;
// Bridged stablecoins that pools still hold: priced as stablecoins, never looked up by symbol.
const BRIDGED = { arbitrum: { "USDC.E": "0xFF970A61A04b1cA14834A43f5dE4533eBDDB5CC8" }, polygon: { "USDC.E": "0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174" }, base: { USDBC: "0xd9aAEc86B65D86f6A7B5B1b0c42FFA531710b6CA" } };
// Price by contract address only: anyone can deploy a token whose symbol() says "USDC".
const PRICED = {};
for (const [c, m] of Object.entries(KNOWN)) for (const [sym, a] of Object.entries({ ...m, ...BRIDGED[c] })) (PRICED[c] ??= {})[a.toLowerCase()] = sym;
/** The listed symbol for a contract on a chain, or null when the contract is not one we know. */
export const listedSymbol = (chain, address) => PRICED[chain]?.[String(address).toLowerCase()] ?? null;
// Uniswap v2 factory on Ethereum (getPair(USDC, WETH) = 0xB4e16d01…C9Dc, checked on chain 23 Dec 2026).
const UNIV2_FACTORY = { ethereum: "0x5C69bEe701ef814a2B6a3EDD4B1652CB9cc5aA6f" };
const UNIV3_FACTORY = { ethereum: "0x1F98431c8aD98523631AE4a59f267346ea31F984", arbitrum: "0x1F98431c8aD98523631AE4a59f267346ea31F984", optimism: "0x1F98431c8aD98523631AE4a59f267346ea31F984", polygon: "0x1F98431c8aD98523631AE4a59f267346ea31F984", base: "0x33128a8fC17869897dcE68Ed026d694621f6FDfD" };

const ERC20 = ["function balanceOf(address) view returns (uint256)", "function decimals() view returns (uint8)", "function symbol() view returns (string)", "function totalSupply() view returns (uint256)"];
const POOL = ["function token0() view returns (address)", "function token1() view returns (address)"];
const AGG = ["function description() view returns (string)", "function latestRoundData() view returns (uint80,int256,uint256,uint256,uint80)", "function decimals() view returns (uint8)"];

/** A request the caller got wrong: answered 400, never charged as an answer. */
export class BadRequest extends Error { constructor(m) { super(m); this.status = 400; } }
/** A value that cannot be established from the chain (unpriced token, unknown contract): 422. */
export class Unresolvable extends Error { constructor(m) { super(m); this.status = 422; } }

const providers = new Map();
export const provider = (chain, url = RPC[chain]) => {
  if (!url) throw new BadRequest(`chain must be one of ${EVM.join(", ")}`);
  if (!providers.has(url)) {
    const p = new ethers.JsonRpcProvider(url, undefined, { staticNetwork: true });
    // EIP-3668 offchain lookups would make this server fetch URLs a resolver or contract chooses (SSRF).
    p.disableCcipRead = true;
    providers.set(url, p);
  }
  return providers.get(url);
};
const host = (url) => new URL(url).host;

// ---- pure parsing (offline-tested in chainminers.test.mjs) ----

/** "Ethereum", "eth", "1", "Arbitrum One" -> "ethereum" | "arbitrum" ...; empty -> fallback; unknown -> BadRequest. */
export function parseChain(raw, fallback = "ethereum") {
  const s = String(raw ?? "").trim();
  if (!s) return fallback;
  const ids = { 1: "ethereum", 8453: "base", 42161: "arbitrum", 10: "optimism", 137: "polygon", 56: "bnb" };
  const k = ids[s] ?? chainKey(s.replace(/\s+(mainnet|network|chain)$/i, ""));
  if (!EVM.includes(k)) throw new BadRequest(`unsupported chain "${s.slice(0, 40)}": one of ${EVM.join(", ")}`);
  return k;
}

/**
 * Find the one chain named inside free text ("USDC on Base"), or null when none is named.
 * Two different chains named is ambiguous and refused; "mainnet" alone means Ethereum, but
 * "Arbitrum mainnet" is Arbitrum.
 */
export function chainIn(text) {
  const t = ` ${String(text).toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;
  const names = { ethereum: [" ethereum ", " eth "], base: [" base "], arbitrum: [" arbitrum "], optimism: [" optimism ", " op "], polygon: [" polygon ", " matic "], bnb: [" bnb ", " bsc ", " binance "] };
  const hits = Object.keys(names).filter((k) => names[k].some((w) => t.includes(w)));
  if (hits.length > 1) throw new BadRequest(`several chains named (${hits.join(", ")}): ask about one`);
  return hits[0] ?? (t.includes(" mainnet ") ? "ethereum" : null);
}

/**
 * The token param of TOKEN_TOTAL_SUPPLY / WALLET_BALANCE, as people write it:
 * "USDC", "USDT on Ethereum (0xdAC1…)", "0xA0b8…", "PYUSD total supply across all chains", "" (native).
 */
export function parseToken(raw) {
  const s = String(raw ?? "").trim();
  const address = s.match(/0x[0-9a-fA-F]{40}/)?.[0] ?? null;
  const word = s.toUpperCase().match(/USDC\.E\b|\b[A-Z][A-Z0-9]{1,9}\b/g) ?? [];
  const known = new Set([...Object.keys(TOKENS), ...Object.values(KNOWN).flatMap(Object.keys), ...Object.values(BRIDGED).flatMap(Object.keys), ...Object.values(NATIVE)]);
  const symbol = word.find((w) => known.has(w)) ?? null;
  const allChains = /\b(all|every|across|total across|combined|multi-?chain)\b.*\bchains?\b|\bacross chains\b/i.test(s);
  const native = !s || (!address && symbol && Object.values(NATIVE).includes(symbol));
  return { address, symbol, words: word, allChains, chain: chainIn(s.replace(/0x[0-9a-fA-F]{40}/, "")), native: !!native };
}

/** "WETH/USDC", "USDC-WETH 0.05%", "WETH/USDC 500" -> { a, b, fee? }; null when it is not a pair. */
export function parsePair(raw) {
  const m = String(raw ?? "").toUpperCase().match(/\b([A-Z][A-Z0-9.]{1,9})\s*[/\-]\s*([A-Z][A-Z0-9.]{1,9})\b(?:\s*(?:POOL)?\s*\(?\s*(\d+(?:\.\d+)?)\s*(%|BPS)?\)?)?/);
  if (!m) return null;
  let fee = null;
  if (m[3]) fee = m[4] === "%" ? Math.round(Number(m[3]) * 10_000) : m[4] === "BPS" ? Number(m[3]) * 100 : Number(m[3]);
  return { a: m[1], b: m[2], fee };
}

export const isTxHash = (s) => /^0x[0-9a-fA-F]{64}$/.test(String(s ?? "").trim());

// ---- chain reads ----

/** USD price from Chainlink (Ethereum mainnet feed), with the round's time. Stablecoins are 1 and say so. */
export async function usd(symbol) {
  const s = PRICE_ALIAS[symbol] ?? symbol;
  if (STABLE.has(s)) return { usd: 1, source: "stablecoin taken at $1" };
  const f = FEEDS[s];
  if (!f) throw new Unresolvable(`no on-chain USD feed for ${symbol}`);
  const c = new ethers.Contract(f.address, AGG, provider("ethereum"));
  const [desc, round, dec] = await Promise.all([c.description(), c.latestRoundData(), c.decimals()]);
  if (desc !== f.description) throw new Error(`feed ${f.address} reports "${desc}", expected "${f.description}"`);
  const age = Date.now() / 1000 - Number(round[3]);
  if (age > f.maxAgeSec) throw new Error(`${f.description} round is ${Math.round(age / 60)} min old`);
  return { usd: Number(round[1]) / 10 ** Number(dec), source: `Chainlink ${f.description} ${f.address}`, updated_at: new Date(Number(round[3]) * 1000).toISOString() };
}

async function erc20(chain, address) {
  const c = new ethers.Contract(address, ERC20, provider(chain));
  const [symbol, decimals] = await Promise.all([c.symbol(), c.decimals()]).catch(() => { throw new Unresolvable(`${address} is not an ERC-20 on ${chain}`); });
  return { c, symbol, decimals: Number(decimals) };
}

// GAS_PRICE_GENERAL {chain} -> {chain, gas_price_gwei, transfer_fee_usd, as_of}
export async function gas({ chain }) {
  const k = parseChain(chain);
  const p = provider(k);
  const [fee, block] = await Promise.all([p.getFeeData(), p.getBlock("latest")]);
  if (fee.gasPrice == null) throw new Error(`${k}: node returned no gas price`);
  const price = await usd(NATIVE[k]);
  const gwei = Number(ethers.formatUnits(fee.gasPrice, "gwei"));
  return {
    chain: k, gas_price_gwei: +gwei.toPrecision(6),
    base_fee_gwei: block.baseFeePerGas != null ? +Number(ethers.formatUnits(block.baseFeePerGas, "gwei")).toPrecision(6) : null,
    transfer_fee_usd: +((21_000 * gwei * 1e-9) * price.usd).toPrecision(4),
    native: NATIVE[k], native_usd: price.usd, as_of: new Date(block.timestamp * 1000).toISOString(),
    block: block.number, source: `eth_gasPrice + latest block from ${host(RPC[k])}; ${price.source}`, method: "simple native transfer = 21000 gas x eth_gasPrice",
  };
}

// ONCHAIN_TX_LOOKUP_GENERAL {tx_hash, chain} -> {tx_hash, status, from, to, block_number, value_eth}
export async function tx({ tx_hash, chain }) {
  const h = String(tx_hash ?? "").trim();
  if (!isTxHash(h)) throw new BadRequest("tx_hash must be a 0x-prefixed 32-byte hash");
  const chains = String(chain ?? "").trim() ? [parseChain(chain)] : EVM; // no chain named: look on every chain we read
  const lookup = async (k, url) => {
    const p = provider(k, url);
    let t;
    try { t = await p.getTransaction(h); } catch (e) { return { k, failed: String(e.shortMessage ?? e.message).slice(0, 80) }; }
    if (!t) return null;
    const r = t.blockNumber != null ? await p.getTransactionReceipt(h) : null;
    const head = r ? await p.getBlockNumber() : null;
    return { k, t, r, head, url };
  };
  // Pruned nodes drop old transaction indexes, so a miss is retried on the archive node where there is one.
  const per = await Promise.all(chains.map(async (k) => {
    const first = await lookup(k, RPC[k]);
    // A mined tx whose receipt the node no longer serves (pruned) is also retried on the archive node.
    const complete = first?.t && (first.t.blockNumber == null || first.r);
    if (complete || !ARCHIVE[k] || ARCHIVE[k] === RPC[k]) return first;
    return (await lookup(k, ARCHIVE[k])) ?? first;
  }));
  const found = per.filter((x) => x?.t);
  const unread = per.filter((x) => x?.failed).map((x) => x.k);
  // "Not found" is only said when every chain searched was actually read.
  if (!found.length && unread.length) throw new Error(`could not read ${unread.join(", ")}: not answering "not found"`);
  // Every chain searched was read, on a node with the full transaction index, and none has it: the intent's
  // own answer is not_found. A pruned node's miss proves nothing, so chains without an archive node refuse.
  const shallow = chains.filter((c) => !ARCHIVE[c]);
  if (!found.length && shallow.length) throw new Unresolvable(`transaction not found on ${chains.join(", ")}; ${shallow.join(", ")} were read on pruned nodes only, so not answering not_found`);
  if (!found.length) return { tx_hash: h, status: "not_found", outcome: "not_found", chains_searched: chains, source: `eth_getTransactionByHash on ${chains.join(", ")}` };
  const { k, t, r, head, url } = found[0];
  return {
    tx_hash: h, chain: k, ...specStatus(txStatus(t, r)),
    from: t.from, to: t.to ?? r?.contractAddress ?? null, block_number: t.blockNumber ?? null,
    value_eth: Number(ethers.formatEther(t.value)), value_unit: NATIVE[k],
    gas_used: r ? Number(r.gasUsed) : null, fee_native: r ? Number(ethers.formatEther(r.gasUsed * (r.gasPrice ?? t.gasPrice ?? 0n))) : null,
    confirmations: r ? head - r.blockNumber + 1 : 0, logs: r ? r.logs.length : 0,
    // ERC-20/721 Transfer events are separate from the transaction's own sender and recipient: listed apart,
    // raw amounts (decimals are the token's), so a reader cannot mistake a log party for the tx's from/to.
    ...(() => { const t = r ? tokenTransfers(r.logs, k) : Object.assign([], { total: 0, truncated: false }); return { token_transfers: [...t], token_transfers_total: t.total, token_transfers_truncated: t.truncated }; })(),
    source: `eth_getTransactionByHash + receipt from ${host(url)}`, also_found_on: found.slice(1).map((f) => f.k), chains_unread: unread,
  };
}

const TRANSFER = ethers.id("Transfer(address,address,uint256)");
// Anyone can emit a Transfer event, so each entry says whether the emitting contract is one we list;
// listed contracts come first, and the total is reported when the list is cut.
export function tokenTransfers(logs, k, max = 8) {
  const topicAddr = (t) => ethers.getAddress("0x" + t.slice(26));
  const all = logs.filter((l) => l.topics?.[0] === TRANSFER && l.topics.length >= 3).map((l) => ({ l, sym: k ? listedSymbol(k, l.address) : null }));
  all.sort((a, b) => (b.sym ? 1 : 0) - (a.sym ? 1 : 0));
  const out = all.slice(0, max).map(({ l, sym }) => ({
    token: l.address, token_symbol: sym ?? null, token_verified: !!sym, from: topicAddr(l.topics[1]), to: topicAddr(l.topics[2]),
    amount_raw: l.topics.length === 4 ? `token id ${BigInt(l.topics[3])}` : (l.data && l.data !== "0x" ? BigInt(l.data.slice(0, 66)).toString() : "0"),
  }));
  return Object.assign(out, { total: all.length, truncated: all.length > max });
}

// The intent's status enum is confirmed | reverted | pending | not_found; our finer outcome is kept beside it.
// An "unknown" pre-Byzantium outcome is still a confirmed (included) transaction.
const SPEC_STATUS = { success: "confirmed", failed: "reverted", unknown: "confirmed", pending: "pending" };
export const specStatus = ({ status, status_basis }) => ({ status: SPEC_STATUS[status], outcome: status, status_basis });

/**
 * Receipts before Byzantium (Ethereum block 4,370,000) carry a state root, not a status, so ethers
 * reports status null. Calling those "failed" is wrong: a call that ran out of gas used all of it,
 * so gas used below the limit means it succeeded; all gas used cannot be told apart and is "unknown".
 */
export function txStatus(t, r) {
  if (!r && t.blockNumber != null) throw new Error(`mined in block ${t.blockNumber} but no node returned its receipt: not answering a status`);
  if (!r) return { status: "pending", status_basis: "not in a block yet" };
  if (r.status === 1) return { status: "success", status_basis: "receipt status 1" };
  if (r.status === 0) return { status: "failed", status_basis: "receipt status 0" };
  return r.gasUsed < t.gasLimit
    ? { status: "success", status_basis: "pre-Byzantium receipt (no status field): gas used below the limit" }
    : { status: "unknown", status_basis: "pre-Byzantium receipt (no status field) and all gas used" };
}

// Words of a question that are never the token it names (checked before the token list is searched).
const FILLER = new Set(["THE", "OF", "ON", "IN", "FOR", "AND", "TOTAL", "SUPPLY", "CURRENT", "CIRCULATING", "TOKEN", "TOKENS", "COIN", "BALANCE", "HOW", "MUCH", "MANY", "WHAT", "IS", "ARE", "DOES", "HOLD", "HOLDS", "MAINNET", "NETWORK", "CHAIN", "ONE", "POS", "CONTRACT", "ADDRESS", "AT", "BLOCK"]);
const CHAIN_WORDS = new Set(["ETHEREUM", "ETH", "BASE", "ARBITRUM", "OPTIMISM", "OP", "POLYGON", "MATIC", "BNB", "BSC", "BINANCE", "SOLANA"]);
const CHAIN_ID = { ethereum: 1, base: 8453, arbitrum: 42161, optimism: 10, polygon: 137, bnb: 56 };
let tokenList; // ponytail: fetched once per instance; pin a copy if tokens.uniswap.org goes away
const uniswapList = () => (tokenList ??= fetch("https://tokens.uniswap.org", { signal: AbortSignal.timeout(8000) }).then((r) => r.json()).then((j) => j.tokens).catch((e) => { tokenList = null; throw e; }));
/**
 * Our listing first (tokenContract). A symbol we do not list is looked up in the Uniswap default token
 * list for that chain; a word matching more than one contract is refused as ambiguous. A given address
 * is never replaced by the list. The supply or balance is still read from the chain itself.
 */
export async function resolveToken(k, t) {
  try { return { addr: tokenContract(k, t), via: null }; } catch (e) {
    if (t.address || !(e instanceof Unresolvable) || (t.symbol && KNOWN[k]?.[t.symbol])) throw e;
  }
  const list = await uniswapList();
  const words = (t.words ?? []).filter((w) => !FILLER.has(w) && !CHAIN_WORDS.has(w));
  const hits = list.filter((x) => x.chainId === CHAIN_ID[k] && words.includes(x.symbol.toUpperCase()));
  const symbols = new Set(hits.map((x) => x.symbol.toUpperCase()));
  if (hits.length !== 1) throw new Unresolvable(hits.length ? `"${[...symbols].join("/")}" matches ${hits.length} contracts on ${k}: pass the token address` : `no known ${t.symbol ?? "token"} contract on ${k}: pass the token address`);
  return { addr: hits[0].address, symbol: hits[0].symbol.toUpperCase(), via: "Uniswap default token list (tokens.uniswap.org)" };
}

/** A 0x address or an ENS name (resolved on Ethereum) -> checksummed address, with the ENS name if one was given. */
export async function resolveAddress(raw) {
  let who = String(raw ?? "").trim(), ens = null;
  if (/\.eth$/i.test(who)) {
    ens = who;
    who = await provider("ethereum").resolveName(who);
    if (!who) throw new Unresolvable(`${ens} does not resolve to an address`);
  }
  if (!ethers.isAddress(who)) throw new BadRequest("address must be a 0x address or an ENS name");
  return { who: ethers.getAddress(who), ens };
}

/**
 * The contract a token param means on a chain. A symbol alone takes the listed contract; a symbol with an
 * address must agree with the listing when there is one, so "USDC (0xfake…)" is refused, not read.
 */
export function tokenContract(k, t) {
  const listed = t.symbol ? KNOWN[k]?.[t.symbol] ?? BRIDGED[k]?.[t.symbol] : null;
  if (t.address && listed && t.address.toLowerCase() !== listed.toLowerCase()) throw new Unresolvable(`${t.address} is not ${t.symbol} on ${k} (listed contract ${listed})`);
  // A well-known symbol on a chain where we list no contract for it cannot be checked: refused, not trusted.
  if (t.address && t.symbol && !listed && !Object.values(NATIVE).includes(t.symbol)) throw new Unresolvable(`no listed ${t.symbol} contract on ${k} to check ${t.address} against`);
  const addr = t.address ?? listed;
  if (!addr) throw new Unresolvable(`no known ${t.symbol ?? "token"} contract on ${k}: pass the token address`);
  return addr;
}

// WALLET_BALANCE_CHECK_GENERAL {address, chain, token} -> {address, chain, balance, token_symbol, as_of}
export async function balance({ address, chain, token }) {
  const k = parseChain(chain || chainIn(token ?? ""));
  const { who, ens } = await resolveAddress(address);
  let t = parseToken(token);
  // "Native" only for this chain's own coin (MATIC is Polygon's POL). Another chain's coin named here is its
  // wrapped token on this chain (ETH on Polygon is WETH), never this chain's native balance.
  const sym = t.symbol === "MATIC" || (!t.symbol && t.words.includes("MATIC")) ? "POL" : t.symbol;
  if (!t.address && sym && Object.values(NATIVE).includes(sym)) {
    t = sym === NATIVE[k] ? { ...t, native: true } : { ...t, native: false, symbol: `W${sym}` };
  }
  const p = provider(k);
  // A few blocks behind the head, so the second node (state root, proof) has the same block and no reorg moves it.
  const block = await p.getBlock((await p.getBlockNumber()) - 3);
  const base = { address: who, ens, chain: k, block: block.number, as_of: new Date(block.timestamp * 1000).toISOString() };
  if (t.native && !t.address) {
    const wei = await p.getBalance(who, block.number);
    const proof = await proofOrUnavailable(k, who, block.number);
    if (!proof.error && proof.balance !== wei) throw new ProofInvalid(`eth_getBalance disagrees with the account proof at block ${block.number}: not answering`);
    return { ...base, balance: Number(ethers.formatEther(wei)), token_symbol: NATIVE[k], token: "native", source: `eth_getBalance at block ${block.number} from ${host(RPC[k])}`,
      ...proofFields(proof) };
  }
  const { addr, via, symbol: wanted } = await resolveToken(k, t);
  const { c, symbol, decimals } = await erc20(k, addr);
  if (wanted && !word(symbol, wanted)) throw new Unresolvable(`${addr} on ${k} reports symbol ${symbol}, not ${wanted}: not answering`);
  const raw = await c.balanceOf(who, { blockTag: block.number });
  const listed = listedSymbol(k, addr);
  // An unlisted contract's symbol() is whatever its deployer wrote, so it is labelled as such.
  return { ...base, balance: Number(ethers.formatUnits(raw, decimals)), token_symbol: listed ? symbol : `${symbol} (unverified contract)`, token: ethers.getAddress(addr), token_verified: !!listed, decimals, source: `balanceOf at block ${block.number} from ${host(RPC[k])}` };
}

// ONCHAIN_METRIC_VERIFY_GENERAL {address, block, chain, metric} -> {balance_gwei, address, block, chain, tx_count}
/**
 * Walk an eth_getProof account proof from a state root and return the account it proves
 * ({nonce, balance} as bigint), or {absent: true} when the proof shows no account at that key.
 * Every node is checked against the hash its parent commits to, so a node that lies about the
 * balance cannot produce a proof that ends at the block's real state root.
 */
/** A proof that does not check out: a lie or corruption, never treated as "no proof available". */
export class ProofInvalid extends Error { status = 503; }
export function verifyAccountProof(stateRoot, address, proof) {
  const nibbles = [...ethers.keccak256(ethers.getAddress(address)).slice(2)].map((c) => parseInt(c, 16));
  let want = stateRoot.toLowerCase(), node = null, i = 0;
  const asHex = (x) => (typeof x === "string" ? x : ethers.encodeRlp(x));
  for (let step = 0; step < proof.length + 1; step++) {
    if (node == null) {
      const raw = proof[step];
      if (!raw) throw new ProofInvalid("account proof ends before reaching the account");
      if (ethers.keccak256(raw) !== want) throw new ProofInvalid(`account proof node ${step} does not hash to its parent's reference`);
      node = ethers.decodeRlp(raw);
    }
    const next = (ref) => {
      if (Array.isArray(ref)) { node = ref; return; } // embedded node (under 32 bytes), no hash to check
      if (ref === "0x") return "absent";
      want = ref.toLowerCase(); node = null;
    };
    if (node.length === 17) {
      if (i === nibbles.length) throw new ProofInvalid("account proof: key ends at a branch");
      if (next(node[nibbles[i++]]) === "absent") return { absent: true };
      continue;
    }
    if (node.length !== 2) throw new ProofInvalid("account proof: bad node");
    const path = [...node[0].slice(2)].map((c) => parseInt(c, 16));
    const flag = path[0], rest = flag & 1 ? path.slice(1) : path.slice(2);
    const here = nibbles.slice(i, i + rest.length);
    if (rest.some((n, j) => n !== here[j])) return { absent: true }; // the path diverges: no account at this key
    i += rest.length;
    if (flag >= 2) { // leaf
      if (i !== nibbles.length) throw new ProofInvalid("account proof: leaf before the end of the key");
      const [nonce, balance] = ethers.decodeRlp(asHex(node[1]));
      return { nonce: nonce === "0x" ? 0n : BigInt(nonce), balance: balance === "0x" ? 0n : BigInt(balance) };
    }
    if (next(node[1]) === "absent") return { absent: true };
  }
  throw new ProofInvalid("account proof did not terminate");
}

/** Prove an account's balance and nonce at block n: state root from one node, proof from another. */
async function provenAccount(k, who, n) {
  const hex = ethers.toQuantity(n);
  const proofNode = ARCHIVE[k] ?? RPC[k], headerNode = RPC[k]; // the same node on chains where we have only one
  const [hdr, pr] = await Promise.all([
    provider(k, headerNode).send("eth_getBlockByNumber", [hex, false]),
    provider(k, proofNode).send("eth_getProof", [who, [], hex]),
  ]);
  if (!hdr?.stateRoot) throw new Error("no block header");
  if (!pr) throw new Error("no account proof returned");
  // From here on the node answered: anything that does not check out is ProofInvalid, never "unavailable".
  let acct;
  try {
    if (!/^0x[0-9a-fA-F]{64}$/.test(hdr.stateRoot)) throw new ProofInvalid("state root is not 32 bytes of hex");
    if (!Array.isArray(pr.accountProof) || !pr.accountProof.every((x) => typeof x === "string" && /^0x([0-9a-fA-F]{2})+$/.test(x))) throw new ProofInvalid("account proof is not a list of hex nodes");
    acct = verifyAccountProof(hdr.stateRoot, who, pr.accountProof);
  } catch (e) { throw e instanceof ProofInvalid ? e : new ProofInvalid(`malformed account proof: ${String(e.shortMessage ?? e.message).slice(0, 80)}`); }
  const got = acct.absent ? { nonce: 0n, balance: 0n } : acct;
  return { ...got, state_root: hdr.stateRoot, header_from: host(headerNode), proof_from: host(proofNode), independent: host(headerNode) !== host(proofNode) };
}

// Only an unreachable node or a missing eth_getProof downgrades to "unverified"; a proof that fails
// to verify, or verifies to a different value, refuses the answer. Verified needs two independent nodes.
async function proofOrUnavailable(k, who, n) {
  try { return await provenAccount(k, who, n); } catch (e) {
    if (e instanceof ProofInvalid) throw new ProofInvalid(`account proof for ${who} at block ${n} does not verify (${e.message}): not answering`);
    return { error: String(e.shortMessage ?? e.message).slice(0, 120) };
  }
}
const proofFields = (proof) => ({
  proof_verified: !proof.error && proof.independent, proof_independent: proof.independent ?? false, state_root: proof.state_root ?? null,
  proof_note: proof.error ? `account proof unavailable (${proof.error}); values are the node's own reads`
    : `eth_getProof from ${proof.proof_from} verified against the state root from ${proof.header_from}${proof.independent ? "" : " (same node: checked, not independent)"}`,
});

export async function metric({ address, block, chain, metric: what }) {
  const k = parseChain(chain);
  if (!ARCHIVE[k]) throw new BadRequest(`historical reads are served for ${Object.keys(ARCHIVE).join(", ")}`);
  const { who, ens } = await resolveAddress(address);
  const n = Number(String(block ?? "").replace(/[,_\s]/g, ""));
  if (!Number.isSafeInteger(n) || n < 0) throw new BadRequest("block must be a block number");
  const p = provider(k, ARCHIVE[k]);
  const head = await p.getBlockNumber();
  if (n > head) throw new BadRequest(`block ${n} is ahead of the chain head ${head}`);
  const want = String(what ?? "").toLowerCase();
  const [wei, nonce] = await Promise.all([
    want.includes("count") || want.includes("nonce") ? null : p.getBalance(who, n),
    want.includes("balance") ? null : p.getTransactionCount(who, n),
  ]).catch((e) => { throw new Error(`archive read failed: ${String(e.shortMessage ?? e.message).slice(0, 120)}`); });
  // Cross-check with a Merkle proof against the block's state root (taken from a second node where
  // there is one). A mismatch is an error, never an answer; a node without eth_getProof leaves the
  // plain reads standing and says so.
  const proof = await proofOrUnavailable(k, who, n);
  if (!proof.error && ((wei != null && proof.balance !== wei) || (nonce != null && BigInt(nonce) !== proof.nonce))) {
    throw new ProofInvalid(`archive read disagrees with the account proof at block ${n} (state root ${proof.state_root}): not answering`);
  }
  return {
    address: who, block: n, chain: k, metric: want || "balance and tx_count",
    ...proofFields(proof),
    ...(ens ? { ens, ens_resolved_at: "latest Ethereum block", ens_note: `${ens} was resolved today, not at block ${n}; the values (and any proof) are for ${who}` } : {}),
    balance_gwei: wei == null ? null : Number(ethers.formatUnits(wei, "gwei")), balance_native: wei == null ? null : Number(ethers.formatEther(wei)), tx_count: nonce,
    source: `eth_getBalance / eth_getTransactionCount at block ${n} from ${host(ARCHIVE[k])}`,
  };
}

// VALIDATOR_PERFORMANCE_VERIFY_GENERAL {validator_index} -> {effective_balance (gwei)}
export async function validator({ validator_index }) {
  const s = String(validator_index ?? "").trim();
  if (!/^\d{1,8}$/.test(s)) throw new BadRequest("validator_index must be a beacon validator index");
  const get = async (path) => {
    const r = await fetch(BEACON + path);
    if (r.status === 404) throw new Unresolvable(`validator ${s} not found on the beacon chain`);
    if (!r.ok) throw new Error(`beacon ${path.split("/").slice(0, 5).join("/")} -> ${r.status}`);
    return (await r.json()).data;
  };
  const head = (await get("/eth/v1/beacon/headers/finalized")).header.message;
  // state_root, not the slot number: the public beacon node refuses numeric state ids.
  const v = await get(`/eth/v1/beacon/states/${head.state_root}/validators/${Number(s)}`);
  const gwei = Number(v.validator.effective_balance);
  return {
    validator_index: Number(v.index), effective_balance: gwei, effective_balance_unit: "gwei", effective_balance_eth: gwei / 1e9,
    balance_gwei: Number(v.balance), status: v.status, slashed: v.validator.slashed, consolidated: gwei > 32e9,
    activation_epoch: Number(v.validator.activation_epoch), exit_epoch: v.validator.exit_epoch === "18446744073709551615" ? null : Number(v.validator.exit_epoch),
    withdrawal_credentials_type: v.validator.withdrawal_credentials.slice(0, 4),
    finalized_slot: Number(head.slot), state_root: head.state_root, source: `beacon API ${host(BEACON)}, finalized state`,
  };
}

// TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL {token} -> {total_supply} (whole tokens, decimals applied)
export async function supply({ token }) {
  const t = parseToken(token);
  if (!t.address && !t.symbol && !t.words.length) throw new BadRequest("token must name a token symbol (USDC, USDT, PYUSD, ...) or a contract address");
  if (t.allChains) {
    if (!TOKENS[t.symbol]) throw new Unresolvable(`cross-chain supply is served for ${Object.keys(TOKENS).join(", ")}`);
    if (t.address && !Object.values(TOKENS[t.symbol]).some((a) => a.toLowerCase() === t.address.toLowerCase())) throw new Unresolvable(`${t.address} is not a ${t.symbol} contract`);
    const per = await supplies(t.symbol);
    const bad = Object.entries(per).filter(([, v]) => v.error);
    if (bad.length) throw new Error(`could not read ${t.symbol} on ${bad.map(([c]) => c).join(", ")}: no partial total`);
    const total = Object.values(per).reduce((a, v) => a + v.supply, 0);
    return { token: t.symbol, scope: "all chains read", total_supply: Math.round(total * 100) / 100, unit: `${t.symbol} (whole tokens)`, by_chain: Object.fromEntries(Object.entries(per).map(([c, v]) => [c, v.supply])), source: "totalSupply() per EVM contract, getTokenSupply on Solana" };
  }
  const k = t.chain ?? "ethereum";
  const { addr, via, symbol: wanted } = await resolveToken(k, t);
  const { c, symbol, decimals } = await erc20(k, addr);
  if (wanted && !word(symbol, wanted)) throw new Unresolvable(`${addr} on ${k} reports symbol ${symbol}, not ${wanted}: not answering`);
  if (t.symbol && t.address && symbol.toUpperCase() !== t.symbol && !word(symbol, t.symbol)) throw new Unresolvable(`${addr} on ${k} is ${symbol}, not ${t.symbol}`);
  const block = await provider(k).getBlockNumber();
  const raw = await c.totalSupply({ blockTag: block });
  return { token: symbol, contract: ethers.getAddress(addr), chain: k, total_supply: Number(ethers.formatUnits(raw, decimals)), unit: `${listedSymbol(k, addr) ? symbol : `${symbol} (unverified contract)`} (whole tokens)`, raw_units: raw.toString(), decimals, token_verified: !!listedSymbol(k, addr), ...(via ? { token_resolved_by: via } : {}), block, source: `totalSupply() at block ${block} from ${host(RPC[k])}` };
}
// USDT on Arbitrum now reports "USD₮0" (Tether's USDT0 upgrade of the same contract): read as USDT.
export const symKey = (x) => { const k = String(x).toUpperCase().replace(/₮/g, "T").replace(/[^A-Z0-9]/g, ""); return k === "USDT0" ? "USDT" : k; };
const word = (a, b) => symKey(a) === symKey(b);

// LIQUIDITY_DEPTH_VERIFY_GENERAL {pool, chain} -> {liquidity_usd}: the USD value of the pool's own token balances.
export async function depth({ pool, chain }) {
  const k = parseChain(chain || chainIn(pool ?? ""));
  const p = provider(k);
  let addr = String(pool ?? "").match(/0x[0-9a-fA-F]{40}/)?.[0];
  let pair = null;
  if (!addr) {
    pair = parsePair(pool);
    if (!pair) throw new BadRequest('pool must be a pool address or a pair such as "WETH/USDC 0.05%"');
    const f = UNIV3_FACTORY[k];
    const [a, b] = [KNOWN[k]?.[pair.a === "ETH" ? "WETH" : pair.a], KNOWN[k]?.[pair.b === "ETH" ? "WETH" : pair.b]];
    if (!f || !a || !b) throw new Unresolvable(`cannot locate ${pair.a}/${pair.b} on ${k}: pass the pool address`);
    const fac = new ethers.Contract(f, ["function getPool(address,address,uint24) view returns (address)"], p);
    const tiers = pair.fee ? [pair.fee] : [100, 500, 3000, 10000];
    const pools = (await Promise.all(tiers.map(async (fee) => ({ fee, at: await fac.getPool(a, b, fee) })))).filter((x) => x.at !== ethers.ZeroAddress);
    if (!pools.length) throw new Unresolvable(`no Uniswap v3 ${pair.a}/${pair.b} pool on ${k}`);
    const valued = await Promise.all(pools.map(async (x) => ({ ...x, v: await poolValue(k, x.at) })));
    const best = valued.sort((x, y) => y.v.liquidity_usd - x.v.liquidity_usd)[0]; // the deepest tier is the pool people mean
    return { pool: best.at, chain: k, fee_tier: best.fee, ...best.v, tiers_seen: valued.map((x) => ({ fee: x.fee, pool: x.at, liquidity_usd: x.v.liquidity_usd })) };
  }
  return { pool: ethers.getAddress(addr), chain: k, ...(await poolValue(k, addr)) };
}

async function poolValue(k, addr) {
  const p = provider(k);
  const c = new ethers.Contract(addr, [...POOL, "function fee() view returns (uint24)"], p);
  const [t0, t1] = await Promise.all([c.token0(), c.token1()]).catch(() => { throw new Unresolvable(`${addr} on ${k} is not a token0/token1 pool`); });
  const block = await p.getBlockNumber();
  const side = async (t) => {
    const listed = listedSymbol(k, t);
    if (!listed) throw new Unresolvable(`${t} on ${k} is not a token Takar prices: liquidity_usd would be a guess`);
    const { c: tok, symbol, decimals } = await erc20(k, t);
    if (!word(symbol, listed)) throw new Error(`${t} on ${k} reports ${symbol}, listed as ${listed}`);
    const amount = Number(ethers.formatUnits(await tok.balanceOf(addr, { blockTag: block }), decimals));
    const price = await usd(listed);
    return { token: ethers.getAddress(t), symbol, amount, usd_price: price.usd, usd: amount * price.usd, price_source: price.source };
  };
  if (t0.toLowerCase() === t1.toLowerCase()) throw new Unresolvable(`${addr} reports the same token on both sides`);
  const tokens = await Promise.all([side(t0), side(t1)]);
  // A genuine Uniswap v3 pool is the factory's pool for its own tokens and fee; anything else is reported as unverified.
  const fee = await c.fee().catch(() => null);
  const f = UNIV3_FACTORY[k];
  const at = fee != null && f ? await new ethers.Contract(f, ["function getPool(address,address,uint24) view returns (address)"], p).getPool(t0, t1, fee).catch(() => null) : null;
  let pool_verified = !!at && at.toLowerCase() === String(addr).toLowerCase(), by = `Uniswap v3 factory ${f}`;
  // A Uniswap v2 pair has no fee(); it is genuine when the v2 factory's getPair returns it.
  if (!pool_verified && UNIV2_FACTORY[k]) {
    const v2 = await new ethers.Contract(UNIV2_FACTORY[k], ["function getPair(address,address) view returns (address)"], p).getPair(t0, t1).catch(() => null);
    if (v2 && v2.toLowerCase() === String(addr).toLowerCase()) { pool_verified = true; by = `Uniswap v2 factory ${UNIV2_FACTORY[k]}`; }
  }
  // Token balances at an arbitrary address are not pool depth: only factory-confirmed pools are answered.
  if (!pool_verified) throw new Unresolvable(`${addr} on ${k} is not a pool the Uniswap v3 or v2 factory confirms`);
  return { liquidity_usd: Math.round(tokens[0].usd + tokens[1].usd), tokens, block, pool_verified, pool_verified_by: by, method: "sum of the pool contract's own token balances at one block, each priced in USD", source: `balanceOf at block ${block} from ${host(RPC[k])}` };
}

export const MINERS = { gas, tx, balance, metric, validator, supply, depth };
