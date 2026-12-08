import assert from "node:assert/strict";
import { contradicted, toClaim, evidenceText } from "./bond.mjs";

const desk = {
  run: "2026-12-03T17:42:26Z",
  checks: [
    { intent: "VALIDATOR_PERFORMANCE_VERIFY_GENERAL", params: { validator_index: 206 }, chain: 314e9,
      answers: [{ miner: "6255", signal: "0xaa" }, { miner: "6220", signal: "0xbb" }],
      vsChain: [{ miner: "6255", state: "contradicts chain", value: 32e9 }, { miner: "6220", state: "matches chain", value: 314e9 }] },
    { nested: { answers: [{ miner: "6255", signal: "0xaa" }], vsChain: [{ miner: "6255", state: "contradicts chain", value: 1 }] } },
    { answers: [{ miner: "7000" }], vsChain: [{ miner: "7000", state: "contradicts chain" }] }, // no signal: not claimable
  ],
};

const found = contradicted(desk);
assert.equal(found.length, 1, "one claim per signal, unsigned answers skipped");
assert.deepEqual([found[0].miner, found[0].signal, found[0].chain], ["6255", "0xaa", 314e9]);
assert.match(evidenceText(found[0]), /miner said 32000000000, chain says 314000000000/);

const two = [...found, { ...found[0], signal: "0xcc" }, { ...found[0], signal: "0xdd" }];
const bonds = { 6255: { amount: 250000n, reserved: 0n } };
const c = toClaim(two, bonds, new Set(["0xcc"]), 100000n);
assert.deepEqual(c.map((x) => [x.signal, x.amount]), [["0xaa", 100000n], ["0xdd", 100000n]], "claimed signal skipped");
const capped = toClaim(two, { 6255: { amount: 150000n, reserved: 0n } }, new Set(), 100000n);
assert.deepEqual(capped.map((x) => x.amount), [100000n, 50000n], "capped at the free stake, then nothing");
assert.equal(toClaim(two, {}, new Set(), 100000n).length, 0, "unbonded miners are never claimed");
console.log("bond: 7 checks ok");

// stakesFor: only miners with a stake are listed; free stake excludes what is under claim
const fake = { bonds: async (id) => (id === "6114" ? { operator: "0xop", amount: 1000000n, reserved: 250000n, unlockAt: 0n } : { operator: "0x0", amount: 0n, reserved: 0n, unlockAt: 0n }) };
const st = await (await import("./bond.mjs")).stakesFor(fake, ["6114", "6194", "6114", "bad"]);
assert.deepEqual(st, { 6114: { operator: "0xop", stakedUsdc: 1, freeUsdc: 0.75, exiting: false } });
console.log("bond stakes: 1 check ok");
// drawSeat: stake-weighted, reproducible from the seed, never an excluded address
{
  const { drawSeat } = await import("./bond.mjs");
  const bonds = [{ miner: "6114", operator: "0xAA", stakedUsdc: 1 }, { miner: "6230", operator: "0xBB", stakedUsdc: 3 }];
  assert.equal(drawSeat(bonds, "0x0").miner, "6114", "ticket 0 falls in the first stake");
  assert.equal(drawSeat(bonds, "0x" + (1_000_000).toString(16)).miner, "6230", "ticket 1,000,000 is past the first stake");
  assert.equal(drawSeat(bonds, "0x0", ["0xaa"]).miner, "6230", "an excluded operator is never drawn, case-insensitive");
  assert.equal(drawSeat(bonds, "0x0", ["0xAA", "0xBB"]), null, "nobody eligible: no seat");
  const seed = "0x" + "ab".repeat(32);
  assert.deepEqual(drawSeat(bonds, seed), drawSeat([...bonds].reverse(), seed), "order of the list does not change the draw");
  const n = { "6114": 0, "6230": 0 };
  for (let i = 0; i < 4000; i++) n[drawSeat(bonds, "0x" + (i * 7919).toString(16)).miner]++;
  assert.ok(n["6230"] > 2 * n["6114"], "the larger stake is drawn more often");
  assert.equal(drawSeat([{ ...bonds[0], unlockAt: 1 }, bonds[1]], "0x0").miner, "6230", "an exiting staker is never drawn");
  console.log("bond panel draw: 7 checks ok");
}
