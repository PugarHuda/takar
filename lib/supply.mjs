// Takar's own read of a stablecoin's supply on each chain it can read: the token contract on each EVM
// chain, the mint on Solana. Used to judge a miner's per-chain breakdown chain by chain.
import { ethers } from "ethers";

export const RPC = {
  ethereum: "https://ethereum-rpc.publicnode.com",
  base: "https://base-rpc.publicnode.com",
  arbitrum: "https://arbitrum-one-rpc.publicnode.com",
  optimism: "https://optimism-rpc.publicnode.com",
  polygon: "https://polygon-bor-rpc.publicnode.com",
  bnb: "https://bsc-rpc.publicnode.com",
  solana: "https://api.mainnet-beta.solana.com",
};

// Contract (EVM) or mint (Solana) per chain. Each one is checked on chain (symbol, decimals) before use.
export const TOKENS = {
  USDC: { ethereum: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", base: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", arbitrum: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", optimism: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", polygon: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", bnb: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d", solana: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" },
  USDT: { ethereum: "0xdAC17F958D2ee523a2206206994597C13D831ec7", arbitrum: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9", optimism: "0x94b008aA00579c1307B0EF2c499aD98a8ce58e58", polygon: "0xc2132D05D31c914a87C6611C10748AEb04B58e8F", bnb: "0x55d398326f99059fF775485246999027B3197955", solana: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB" },
  PYUSD: { ethereum: "0x6c3ea9036406852006290770BEdFcAbA0e23A0e8", solana: "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo" },
};

const ERC20 = ["function totalSupply() view returns (uint256)", "function decimals() view returns (uint8)", "function symbol() view returns (string)"];

async function evm(chain, address) {
  const c = new ethers.Contract(address, ERC20, new ethers.JsonRpcProvider(RPC[chain], undefined, { staticNetwork: true }));
  const [s, d, sym] = await Promise.all([c.totalSupply(), c.decimals(), c.symbol()]);
  return { supply: Number(ethers.formatUnits(s, d)), symbol: sym, decimals: Number(d) };
}

async function solana(mint) {
  const r = await fetch(RPC.solana, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getTokenSupply", params: [mint] }) }).then((x) => x.json());
  if (!r.result) throw new Error(r.error?.message ?? "no result");
  return { supply: Number(r.result.value.uiAmountString), decimals: r.result.value.decimals };
}

/** { chain: { supply, symbol?, decimals } } for every chain read; a chain that fails is { error } (never dropped silently). */
export async function supplies(sym) {
  const out = {};
  await Promise.all(Object.entries(TOKENS[sym] ?? {}).map(async ([chain, addr]) => {
    try { out[chain] = chain === "solana" ? await solana(addr) : await evm(chain, addr); } catch (e) { out[chain] = { error: String(e.message).slice(0, 120) }; }
  }));
  return out;
}

// Chain names as miners write them -> ours.
const ALIAS = { eth: "ethereum", mainnet: "ethereum", op: "optimism", "op mainnet": "optimism", matic: "polygon", "polygon pos": "polygon", bsc: "bnb", "bnb chain": "bnb", "binance smart chain": "bnb", arbitrum_one: "arbitrum", "arbitrum one": "arbitrum" };
export const chainKey = (k) => { const s = String(k).toLowerCase().trim(); return ALIAS[s] ?? s; };

/** Judge a miner's by_chain against Takar's own reads, chain by chain. tol is relative (supply moves between reads). */
export function judgeByChain(byChain, ours, tol = 0.002) {
  const rows = [];
  for (const [k, v] of Object.entries(byChain ?? {})) {
    const chain = chainKey(k), theirs = Number(v), mine = ours[chain];
    if (!Number.isFinite(theirs)) { rows.push({ chain, state: "not a number" }); continue; }
    if (!mine || mine.error || !Number.isFinite(mine.supply)) { rows.push({ chain, theirs, state: "not read by Takar" }); continue; }
    rows.push({ chain, theirs, takar: mine.supply, state: Math.abs(theirs / mine.supply - 1) <= tol ? "matches chain" : "contradicts chain" });
  }
  const n = (s) => rows.filter((r) => r.state === s).length;
  return { rows, matched: n("matches chain"), contradicted: n("contradicts chain"), unread: n("not read by Takar") };
}
