// Chain desks (#47 validators, #51 stablecoins, #54 settlements), offline.
import assert from "node:assert/strict";
import { attestationIncident, exposure, againstChain, stablecoinRisk, treasury, routeCompare, reconcileLeg, reservesAgree, slippageCurve, deskAlerts } from "./desks.mjs";

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const ideal = { head: "100", target: "200", source: "100", inactivity: "0" };
const v = { index: "7", status: "active_ongoing", slashed: false };

ok(attestationIncident(v, ideal, ideal).cause === null, "a full attestation is no incident");
ok(attestationIncident(v, {}, ideal).shortfallGwei === 0 && attestationIncident(v, {}, ideal).noRewardsData, "no reward row is unknown, not a loss");
ok(attestationIncident(v, { head: "0", target: "-200", source: "-100" }, ideal).cause.startsWith("offline"), "three missed votes = offline");
ok(attestationIncident(v, { head: "0", target: "-200", source: "100" }, ideal).cause.startsWith("late"), "target missed, source in = late");
ok(attestationIncident(v, { head: "0", target: "200", source: "100" }, ideal).cause === "slow head vote", "head only = slow head vote");
ok(attestationIncident(v, { head: "0", target: "-200", source: "-100" }, ideal).shortfallGwei === 700, "shortfall counts penalties too");
ok(attestationIncident({ ...v, status: "withdrawal_done" }, {}, ideal).cause === "not active", "an exited validator is not an incident");
ok(Math.abs(exposure(1e9, 3000).dayUsd - 225 * 3000) < 1e-6, "one ETH an epoch is 225 ETH a day");
ok(againstChain({ effective_balance: 32e9 }, 32e9, "effective_balance").state === "matches chain", "same balance matches");
ok(againstChain({ effective_balance: 31e9 }, 32e9, "effective_balance").state === "contradicts chain", "a wrong balance is caught");

ok(stablecoinRisk({ symbol: "A", supplyChain: 100, reserve: 101, pegs: [1, 0.9999] }).action === "HOLD", "covered, on peg, two prices = HOLD");
ok(stablecoinRisk({ symbol: "A", supplyChain: 100, reserve: 95, pegs: [1, 1] }).action === "REDUCE", "reserve below supply = REDUCE");
ok(stablecoinRisk({ symbol: "A", supplyChain: 100, reserve: 101, pegs: [0.99, 0.99] }).action === "REDUCE", "a depeg = REDUCE");
ok(stablecoinRisk({ symbol: "A", supplyChain: 100, reserve: null, pegs: [1, 1] }).action === "WATCH", "no reserve answer = WATCH, not HOLD");
ok(stablecoinRisk({ symbol: "A", supplyChain: 100, reserve: 101, pegs: [1] }).action === "WATCH", "one price is not two");
ok(stablecoinRisk({ symbol: "A", supplyChain: 60, supplyAll: 100, reserve: 95, oracle: 1, pegs: [1] }).action === "REDUCE", "reserve above Ethereum supply but below all chains = REDUCE");
ok(stablecoinRisk({ symbol: "A", supplyChain: 60, supplyAll: 100, reserve: 103, oracle: 1, pegs: [1] }).cover > 1, "cover is taken over all chains when known");
ok(stablecoinRisk({ symbol: "A", supplyChain: 100, reserve: 101, oracle: 0.99, pegs: [1] }).action === "REDUCE", "the oracle off peg = REDUCE even if the miner says $1");
ok(stablecoinRisk({ symbol: "A", supplyChain: 100, reserve: 101, oracle: 1, pegs: [1] }).action === "HOLD", "oracle plus one miner price are two prices");
ok(/99\.5–100\.1%/.test(stablecoinRisk({ symbol: "A", supplyChain: 60, supplyAll: 1000, reserves: [995, 1001], reserveWhy: "the two differ", oracle: 1, pegs: [1] }).reasons.join()), "an unagreed pair still shows the cover range");
const t = treasury([{ symbol: "A", usd: 600 }, { symbol: "B", usd: 400 }], [{ symbol: "A", action: "HOLD", reasons: [], exitUsd: 300 }, { symbol: "B", action: "REDUCE", reasons: ["x"] }]);
ok(t.atRisk === 400 && t.rows[0].exitShare === 0.5, "treasury: exposure at risk and exit capacity");

const r = routeCompare([{ by: "a", amountOut: 990 }, { by: "b", amountOut: 1000 }, { by: "c", amountOut: NaN }]);
ok(r.length === 2 && r[0].by === "b" && r[1].behindBps === 100, "routes: best first, the rest in bps behind, junk dropped");

const sep = { state: "settled", toSupplier: "960000", toBuyer: "40000", tx: "0xAB" };
ok(reconcileLeg({ caseId: "x", sepolia: sep, solanaOpen: true, solanaSettle: { confirmed: true, toSupplier: "960000", toBuyer: "40000", sepoliaTx: "0xab" } }).state === "complete", "same split on both chains");
ok(reconcileLeg({ caseId: "x", sepolia: sep, solanaOpen: true, solanaSettle: { confirmed: true, toSupplier: "1000000", toBuyer: "0", sepoliaTx: "0xab" } }).state === "inconsistent", "a different split is inconsistent");
ok(reconcileLeg({ caseId: "x", sepolia: { state: "open" }, solanaOpen: true, solanaSettle: null }).state === "incomplete", "locked, waiting on Sepolia = incomplete");
ok(reconcileLeg({ caseId: "x", sepolia: { state: "open" }, solanaOpen: true, solanaSettle: { confirmed: true } }).state === "inconsistent", "Solana paid before Sepolia settled = inconsistent");
ok(reconcileLeg({ caseId: "x", sepolia: { state: "settled", toSupplier: null }, solanaOpen: true, solanaSettle: { confirmed: true, toSupplier: "1" } }).state === "unverified", "an unread Sepolia split is unverified, not inconsistent");
ok(reservesAgree([178743554720.0062, 178743554720006200], 80e9).agreed === 178743554720.0062, "same reserve in whole and micro units agrees");
ok(reservesAgree([68e9, 70e9], 45e9).agreed === null, "reserves 3% apart do not agree");
ok(reservesAgree([68.16e9, 68.555e9, 68.2e9], 45e9).agreed === 68.16e9, "a third figure that matches one of two disagreeing ones settles it");
{
  const c = slippageCurve([{ size: 1, pool: "0.05%", out: 2000 }, { size: 1, pool: "0.3%", out: 1990 }, { size: 100, pool: "0.05%", out: 190000 }, { size: 100, pool: "0.3%", out: 196000 }]);
  ok(c.length === 2 && c[1].pool === "0.3%", "per size, the pool that pays most (the deep pool can lose at size)");
  ok(c[0].slippageBps === 0 && c[1].slippageBps === 200, "slippage against the best price at the smallest size: 1960 vs 2000 = 200 bps");
}
{
  const a = deskAlerts([
    { at: "t1", desk: "stablecoins", summary: { actions: { USDC: "HOLD", USDT: "HOLD" } } },
    { at: "t2", desk: "validators", summary: { epoch: 9, rate: 0.03, paidChecks: ["206: disagree; 6204 contradicts chain, 6255 matches chain"] } },
    { at: "t3", desk: "stablecoins", summary: { actions: { USDC: "REDUCE", USDT: "HOLD" }, reasons: { USDC: ["price 0.9800 is outside $1"] } } },
    { at: "t4", desk: "settlements", summary: { legs: { inconsistent: 0 } } },
  ]);
  ok(a.length === 2 && a[0].title === "USDC: HOLD → REDUCE" && /0.98/.test(a[0].detail), "an action that moved is an alert, newest first; an unchanged one is not");
  ok(/1 paid answer/.test(a[1].title), "a paid answer that contradicted the chain is an alert");
}
console.log(`desks: ${n} checks ok`);

{
  const { perChain } = await import("./desks.mjs");
  const r = perChain({ ethereum: "1374280352.971635", solana: "728212621.593839" }, 1374280352.97);
  assert.equal(r.ethereum, "matches chain"); assert.equal(Math.round(r.sum), 2102492975);
  assert.equal(perChain({ Ethereum: "1000" }, 2000).ethereum, "contradicts chain");
  assert.equal(perChain({ solana: "5" }, 2000).ethereum, "not reported");
  assert.equal(perChain(null, 1), null);
  console.log("desks per-chain: 4 checks ok");
}

{
  const { confidence } = await import("./desks.mjs");
  const c = confidence([{ source: "chain", value: 100 }, { source: "6194", value: 100.2 }, { source: "6220", value: 100.1 }, { source: "6121", value: 32 }]);
  assert.deepEqual([c.level, c.agreeing, c.of, c.sources], ["high", 3, 4, ["chain", "6194", "6220"]]);
  assert.equal(confidence([{ source: "chain", value: 1 }, { source: "m", value: 2 }]).level, "low");
  assert.equal(confidence([{ source: "chain", value: 1 }, { source: "m", value: 1.001 }]).level, "medium");
  assert.equal(confidence([]).level, "none");
  console.log("desks confidence: 4 checks ok");
}

{
  const { deskAlerts } = await import("./desks.mjs");
  const log = [{ at: "t1", desk: "stablecoins", file: "f", summary: { actions: { USDC: "HOLD" }, perChainJudged: { USDC: ["6194: 6 chains match, 1 contradict, 0 not read"], USDT: ["6194: 6 chains match, 0 contradict, 0 not read"] } } }];
  const a = deskAlerts(log);
  assert.equal(a.length, 1); assert.match(a[0].title, /USDC: miner 6194's per-chain supply contradicts the chain on 1 chain/);
  console.log("per-chain alerts: 2 checks ok");
}
