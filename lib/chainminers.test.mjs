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
import { txStatus, specStatus } from "./chainminers.mjs";
assert.equal(txStatus({ gasLimit: 21000n }, null).status, "pending");
// the intent's enum: confirmed | reverted | pending | not_found
assert.equal(specStatus(txStatus({ gasLimit: 21000n }, { status: 1, gasUsed: 21000n })).status, "confirmed");
assert.equal(specStatus(txStatus({ gasLimit: 21000n }, { status: 0, gasUsed: 21000n })).status, "reverted");
assert.equal(specStatus(txStatus({ gasLimit: 21000n }, { status: null, gasUsed: 21000n })).outcome, "unknown");
assert.throws(() => txStatus({ gasLimit: 21000n, blockNumber: 19045597 }, null), /no node returned its receipt/); // mined, receipt pruned: never "pending"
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

// token_transfers: a Transfer log's parties come from topics 1 and 2, never from the tx itself.
{
  const { tokenTransfers } = await import("./chainminers.mjs");
  const { ethers } = await import("ethers");
  const pad = (a) => "0x" + a.slice(2).toLowerCase().padStart(64, "0");
  const A = "0x22f9dcf4647084d6c31b2765f6910cd85c178c18", B = "0xc64350c0eab6faed8f17cc2cdff0761c53fb4152";
  const logs = [
    { address: "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2", topics: [ethers.id("Transfer(address,address,uint256)"), pad(A), pad(B)], data: "0x" + (39078681016358335n).toString(16).padStart(64, "0") },
    { address: "0x1", topics: [ethers.id("Approval(address,address,uint256)"), pad(A), pad(B)], data: "0x" },
  ];
  const t = tokenTransfers(logs, "ethereum");
  if (!t[0].token_verified || t[0].token_symbol !== "WETH" || t.total !== 1 || t.truncated) throw new Error("tokenTransfers listing: " + JSON.stringify(t));
  if (t.length !== 1 || t[0].from !== ethers.getAddress(A) || t[0].to !== ethers.getAddress(B) || t[0].amount_raw !== "39078681016358335") throw new Error("tokenTransfers: " + JSON.stringify(t));
  console.log("chainminers token_transfers: 1 check ok");
}

// verifyAccountProof: a real eth_getProof (lib/fixtures/account-proof.json) proves balance and nonce; a wrong
// root, a tampered node and another address are refused or proven absent, never mis-proven.
{
  const { verifyAccountProof } = await import("./chainminers.mjs");
  const { readFileSync } = await import("node:fs");
  const f = JSON.parse(readFileSync(new URL("./fixtures/account-proof.json", import.meta.url), "utf8"));
  const ok = verifyAccountProof(f.stateRoot, f.address, f.accountProof);
  if (ok.balance !== BigInt(f.balance) || ok.nonce !== BigInt(f.nonce)) throw new Error("proof: wrong account");
  const throws = (fn, what) => { try { fn(); } catch { return; } throw new Error(`proof: ${what} accepted`); };
  throws(() => verifyAccountProof("0x" + "11".repeat(32), f.address, f.accountProof), "wrong state root");
  const { ProofInvalid } = await import("./chainminers.mjs");
  try { verifyAccountProof("0x" + "11".repeat(32), f.address, f.accountProof); } catch (e) { if (!(e instanceof ProofInvalid)) throw new Error("proof: bad root must be ProofInvalid, not a transport error"); }
  const bad = [...f.accountProof]; const last = bad.at(-1); bad[bad.length - 1] = last.slice(0, -2) + (last.slice(-2) === "00" ? "01" : "00");
  throws(() => verifyAccountProof(f.stateRoot, f.address, bad), "tampered leaf");
  let other; try { other = verifyAccountProof(f.stateRoot, "0x1111111111111111111111111111111111111112", f.accountProof); } catch { other = { refused: true }; }
  if (other.balance != null && other.balance === BigInt(f.balance)) throw new Error("proof: another address proven with this proof");
  // A garbage node (valid hex, but its hash is wrong) and a non-hash reference are ProofInvalid, not crashes.
  for (const junk of [["0xc0"], [f.accountProof[0].slice(0, 10)]]) {
    try { verifyAccountProof(f.stateRoot, f.address, junk); throw new Error("junk accepted"); } catch (e) { if (!(e instanceof ProofInvalid)) throw new Error("proof: junk must be ProofInvalid: " + e.message); }
  }
  console.log("chainminers account proof: 6 checks ok");
}

// Token list lookup: filler words are never a token, two contracts for one symbol are refused.
{
  const { resolveToken, parseToken: pt, Unresolvable: U } = await import("./chainminers.mjs");
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ json: async () => ({ tokens: [
    { chainId: 1, symbol: "TOTAL", address: "0x0000000000000000000000000000000000000001" },
    { chainId: 1, symbol: "LINK", address: "0x514910771AF9Ca656af840dff83E8264EcF986CA" },
    { chainId: 1, symbol: "DUP", address: "0x0000000000000000000000000000000000000002" },
    { chainId: 1, symbol: "DUP", address: "0x0000000000000000000000000000000000000003" },
  ] }) });
  const r = await resolveToken("ethereum", pt("total supply of LINK on ethereum"));
  assert.equal(r.symbol, "LINK");
  await assert.rejects(resolveToken("ethereum", pt("DUP")), U);
  await assert.rejects(resolveToken("ethereum", pt("total supply")), U); // only filler: nothing to look up
  globalThis.fetch = realFetch;
  console.log("chainminers token list: 3 checks ok");
}
{
  const { symKey } = await import("./chainminers.mjs");
  assert.equal(symKey("USD₮0"), "USDT"); assert.equal(symKey("USDC.e"), "USDCE"); assert.notEqual(symKey("USDT"), symKey("USDC"));
  console.log("chainminers symbol key: 3 checks ok");
}
