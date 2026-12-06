import assert from "node:assert/strict";
import { judgeByChain, chainKey } from "./supply.mjs";
const ours = { ethereum: { supply: 1374087629.29 }, solana: { supply: 727720417.65 }, base: { error: "timeout" } };
const r = judgeByChain({ ethereum: "1374087629.293112", Solana: "727720417.648594", base: "5", tron: "1" }, ours);
assert.deepEqual(r.rows.map((x) => [x.chain, x.state]), [["ethereum", "matches chain"], ["solana", "matches chain"], ["base", "not read by Takar"], ["tron", "not read by Takar"]]);
assert.equal(judgeByChain({ solana: "700000000" }, ours).contradicted, 1, "a per-chain figure off by 4% contradicts");
assert.equal(chainKey("BSC"), "bnb"); assert.equal(chainKey("OP Mainnet"), "optimism");
console.log("supply per chain: 4 checks ok");
