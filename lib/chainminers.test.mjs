// Offline checks for the chain miners' request parsing. Live reads: scripts/chain-miners-smoke.mjs.
import assert from "node:assert/strict";
import { parseChain, parseToken, parsePair, chainIn, isTxHash, BadRequest } from "./chainminers.mjs";

assert.equal(parseChain(""), "ethereum");
assert.equal(parseChain("Ethereum Mainnet"), "ethereum");
assert.equal(parseChain("Arbitrum One"), "arbitrum");
assert.equal(parseChain("8453"), "base");
assert.equal(parseChain("BSC"), "bnb");
assert.throws(() => parseChain("solana"), BadRequest);

assert.equal(chainIn("USDC on Base"), "base");
assert.equal(chainIn("database"), null); // "base" inside a word is not the chain

let t = parseToken("USDT on Ethereum (0xdAC17F958D2ee523a2206206994597C13D831ec7)");
assert.deepEqual([t.symbol, t.chain, t.allChains, !!t.address], ["USDT", "ethereum", false, true]);
t = parseToken("PYUSD total supply across all chains");
assert.deepEqual([t.symbol, t.allChains], ["PYUSD", true]);
assert.equal(parseToken("").native, true);
assert.equal(parseToken("ETH").native, true);
assert.equal(parseToken("USDC").native, false);

assert.deepEqual(parsePair("WETH/USDC 0.05%"), { a: "WETH", b: "USDC", fee: 500 });
assert.deepEqual(parsePair("usdc-weth"), { a: "USDC", b: "WETH", fee: null });
assert.equal(parsePair("0xabc"), null);

assert.equal(isTxHash("0x" + "a".repeat(64)), true);
assert.equal(isTxHash("0x" + "a".repeat(63)), false);
console.log("chainminers: 21 checks ok");
import { txStatus } from "./chainminers.mjs";
assert.equal(txStatus({ gasLimit: 21000n }, null).status, "pending");
assert.equal(txStatus({ gasLimit: 21000n }, { status: 0, gasUsed: 21000n }).status, "failed");
assert.equal(txStatus({ gasLimit: 90000n }, { status: null, gasUsed: 21000n }).status, "success");
assert.equal(txStatus({ gasLimit: 21000n }, { status: null, gasUsed: 21000n }).status, "unknown");
console.log("chainminers txStatus: 4 checks ok");
import { listedSymbol, tokenContract, Unresolvable } from "./chainminers.mjs";
assert.equal(chainIn("Arbitrum mainnet"), "arbitrum"); // "mainnet" must not win over a named chain
assert.equal(chainIn("USDC mainnet"), "ethereum");
assert.throws(() => chainIn("USDC on Base and Ethereum"), BadRequest);
assert.equal(listedSymbol("ethereum", "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48"), "USDC");
assert.equal(listedSymbol("ethereum", "0x000000000000000000000000000000000000dEaD"), null);
assert.equal(listedSymbol("arbitrum", "0xFF970A61A04b1cA14834A43f5dE4533eBDDB5CC8"), "USDC.E");
assert.throws(() => tokenContract("ethereum", parseToken("USDC 0x000000000000000000000000000000000000dEaD")), Unresolvable); // spoofed USDC
assert.equal(tokenContract("ethereum", parseToken("USDC")), "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48");
console.log("chainminers identity: 8 checks ok");
assert.equal(parseToken("USDC.e 0x000000000000000000000000000000000000dEaD").symbol, "USDC.E");
assert.throws(() => tokenContract("arbitrum", parseToken("USDC.e 0x000000000000000000000000000000000000dEaD")), Unresolvable);
assert.throws(() => tokenContract("base", parseToken("USDbC 0x000000000000000000000000000000000000dEaD")), Unresolvable);
assert.throws(() => tokenContract("bnb", parseToken("PYUSD 0x000000000000000000000000000000000000dEaD")), Unresolvable); // no listing there to check against
console.log("chainminers bridged/unlisted: 4 checks ok");
