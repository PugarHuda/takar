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
