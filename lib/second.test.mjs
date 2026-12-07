// Second-opinion rules, no network.  node lib/second.test.mjs
import assert from "node:assert/strict";
import { same, compare, order, secondOpinion, quorumAnswer, upstreams, independence } from "./second.mjs";

assert.ok(same(100, 101.5), "numbers within 2%");
assert.ok(!same(100, 110));
assert.ok(same("Argentina ", "argentina"));
assert.ok(same("São Paulo", "Sao Paulo"), "accents aside");
assert.ok(!same(true, "true"), "a boolean only equals a boolean");
const c = compare({ price: 100, currency: "USD", sources: ["a"], as_of: "x" }, { price: 130, currency: "usd", sources: ["b"], note: "y" });
assert.deepEqual([c.compared, c.differ], [["price", "currency"], ["price"]], "metadata fields are never compared");

const nodeRank = [{ id: "1", slug: "a" }, { id: "2", slug: "b" }, { id: "3", slug: "c" }, { id: "4", slug: "d" }];
const rep = [{ minerId: "3", answered: 10, score: 0.8 }, { minerId: "1", answered: 10, score: 0.2, right: 2, wrong: 8 }, { minerId: "2", answered: 0, score: 0 }];
assert.deepEqual(order(nodeRank, rep, ["4"]).map((m) => m.id), ["3", "1", "2"], "on-chain record first, then node rank; excluded ids dropped");
assert.deepEqual(order(nodeRank, rep, [], ["2"]).map((m) => m.id), ["2", "3", "1", "4"], "a pinned miner is asked first");
assert.deepEqual(order(nodeRank, rep, [], ["1"]).map((m) => m.id), ["3", "1", "2", "4"], "a pin lapses once the record holds more wrong answers than right");
assert.deepEqual(order(nodeRank, [{ minerId: "2", answered: 9, score: 0.35, right: 6, wrong: 0, unusable: 3 }], [], ["2"]).map((m) => m.id)[0], "2", "unusable answers alone do not end a pin");
assert.deepEqual(order(nodeRank, rep, [], ["9"]).map((m) => m.id), ["3", "1", "2", "4"], "a pin for a miner the node does not list changes nothing");

const answers = { 1: { outcome: "yes", winner: "Argentina" }, 2: { outcome: "yes", winner: "argentina" }, 3: { outcome: "no", winner: null } };
const ask = async ({ minerId }) => ({ result_shape: answers[minerId] ? "intent" : "raw", result: answers[minerId] ?? {}, ledger: { miner: { id: minerId }, paidMicroUsdc: "10000" }, signal_hash: "0x" + minerId });
const ranked = async () => nodeRank;
const agree = await secondOpinion({ intent: "X", params: {} }, { ask, ranked });
assert.equal(agree.verdict, "agree"); assert.equal(agree.costUsd, 0.02);
const dis = await secondOpinion({ intent: "X", params: {} }, { ask, ranked, reputation: rep });
assert.equal(dis.verdict, "disagree", "miner 3 (best record) says no, miner 1 says yes");
assert.deepEqual(dis.differ, ["outcome"]);
const third = await secondOpinion({ intent: "X", params: {} }, { ask, ranked: async () => [{ id: "4" }, { id: "1" }, { id: "2" }] });
assert.equal(third.verdict, "agree", "an unusable answer brings in a third miner");
assert.equal(third.answers.length, 3);
const lonely = await secondOpinion({ intent: "X", params: {} }, { ask, ranked: async () => [{ id: "1" }] });
assert.equal(lonely.verdict, "insufficient");
// The node answering from a different miner than the one asked is not that miner's opinion.
const swapped = async ({ minerId }) => ({ result_shape: "intent", result: { outcome: "yes" }, ledger: { miner: { id: "9" } } });
assert.equal((await secondOpinion({ intent: "X", params: {} }, { ask: swapped, ranked })).verdict, "insufficient");
const abst = { 1: { outcome: "unresolved" }, 2: { outcome: "no" }, 3: { outcome: "no" } };
const ab = await secondOpinion({ intent: "X", params: {} }, { ask: async ({ minerId }) => ({ result_shape: "intent", result: abst[minerId] ?? {}, ledger: { miner: { id: minerId } } }), ranked: async () => [{ id: "1" }, { id: "2" }, { id: "3" }] });
assert.equal(ab.verdict, "agree", "an abstention is replaced by the next miner"); assert.equal(ab.answers[0].why, "abstained (unresolved)");
const sameOp = await secondOpinion({ intent: "X", params: {} }, { ask, ranked: async () => [{ id: "1" }, { id: "2" }, { id: "3" }], operatorOf: (id) => (id === "3" ? "0xB" : "0xA") });
assert.equal(sameOp.answers[1].why, "same operator as another answer", "one operator running two miners is one opinion");
assert.equal(sameOp.verdict, "disagree", "the third miner, from another operator, is asked instead");
const strict = await secondOpinion({ intent: "X", params: {} }, { ask, ranked, operatorOf: (id) => (id === "1" ? "0xA" : null), strictOperators: true });
assert.equal(strict.verdict, "insufficient", "unknown operators fail closed");
const q = quorumAnswer("E?", agree, "rule");
assert.equal(q.outcome, "yes"); assert.equal(q.confidence, "medium"); assert.equal(q.winner, "Argentina");
assert.equal(quorumAnswer("E?", { ...agree, answer: { outcome: "yes", winner: "yes" } }, "rule").winner, null, "an echoed outcome is not a winner"); assert.equal(q.sources.length, 2);
assert.equal(quorumAnswer("E?", dis, "rule"), null, "no quorum, no answer");
assert.equal(quorumAnswer("E?", { verdict: "agree", answer: { outcome: "unresolved" }, answers: [] }, "rule"), null, "agreeing on unresolved is not an answer");
console.log("second-opinion rules: 30 checks ok");
// Tolerance follows what the field measures; nested answers are compared field by field.
assert.ok(!same(100, 101, "price_usd"), "prices agree only within 0.5%");
assert.ok(same(20.4, 21.2, "temperature_c"), "temperatures within 1 degree");
assert.ok(!same(20, 22, "temperature_c"));
assert.ok(same(30, 32.5, "wind_gust_kmh"), "wind within 10%");
const nested = compare({ current: { temperature_c: 20, wind_kmh: 10 }, sources: [{ a: 1 }] }, { current: { temperature_c: 20.5, wind_kmh: 30 } });
assert.deepEqual([nested.compared, nested.differ], [["current.temperature_c", "current.wind_kmh"], ["current.wind_kmh"]], "nested fields compared, metadata still ignored");
assert.equal(nested.spread["current.temperature_c"], 0.5, "agreement has a width");
console.log("tolerance and nesting: 7 checks ok");
// An answer that leaves the compared field empty is set aside and the next miner is asked.
const sparse = { 1: { matched: true, name: "Bank Rossiya" }, 2: { matched: null, name: null, match_score: 1 }, 3: { matched: true, name: "Bank Rossiya" } };
const sp = await secondOpinion({ intent: "X", params: {} }, { ask: async ({ minerId }) => ({ result_shape: "intent", result: sparse[minerId], ledger: { miner: { id: minerId } } }), ranked: async () => [{ id: "1" }, { id: "2" }, { id: "3" }] });
assert.equal(sp.verdict, "agree"); assert.equal(sp.answers[1].why, "no filled field in common with the other answer");
const sp2 = await secondOpinion({ intent: "X", params: {} }, { ask: async ({ minerId }) => ({ result_shape: "intent", result: sparse[minerId], ledger: { miner: { id: minerId } } }), ranked: async () => [{ id: "1" }, { id: "2" }] });
assert.equal(sp2.verdict, "insufficient"); assert.match(sp2.why, /share no comparable field/);
console.log("sparse answers: 4 checks ok");
assert.deepEqual(compare({ matched: true, lists: ["ofac_sdn_xml"] }, { matched: true, lists: ["OFAC SDN"] }).differ, [], "a different label for the list checked is not a disagreement");
console.log("lists: 1 check ok");
// `fields`: the verdict rests on the decision fields only, and both must fill them.
{
  const reg = { 1: { active: true, registered_address: "86 Brookes St, AU-QLD" }, 2: { active: true, registered_address: "86 Brookes St" }, 3: { active: null, registered_address: "x" }, 4: { active: true } };
  const run = (ids, fields) => secondOpinion({ intent: "X", params: {} }, { ask: async ({ minerId }) => ({ result_shape: "intent", result: reg[minerId], ledger: { miner: { id: minerId } } }), ranked: async () => ids.map((id) => ({ id })), fields });
  const f = await run(["1", "2"], ["active"]);
  assert.equal(f.verdict, "agree"); assert.deepEqual(f.other_differences, ["registered_address"]);
  assert.equal((await run(["1", "2"])).verdict, "disagree", "without fields every field counts");
  const g = await run(["1", "3", "4"], ["active"]);
  assert.equal(g.verdict, "agree", "an answer that leaves the decision field empty is replaced"); assert.equal(g.answers.length, 3);
  console.log("decision fields: 5 checks ok");
}
{
  // Escalate (adopted from Colony): a third opinion only on disagreement, within a USD cap; still "disagree".
  const esc = await secondOpinion({ intent: "X", params: {} }, { ask, ranked, reputation: rep, escalate: true });
  assert.equal(esc.verdict, "disagree", "never a vote");
  assert.equal(esc.escalation.sides_with, "second", "miner 2 says yes, like miner 1 (the second answer)");
  assert.equal(esc.costUsd, 0.03);
  const capped = await secondOpinion({ intent: "X", params: {} }, { ask, ranked, reputation: rep, escalate: true, maxUsd: 0.02 });
  assert.equal(capped.escalation.why, "budget reached"); assert.equal(capped.costUsd, 0.02);
  const calm = await secondOpinion({ intent: "X", params: {} }, { ask, ranked, escalate: true });
  assert.equal(calm.verdict, "agree"); assert.equal(calm.costUsd, 0.02, "agreement buys nothing extra"); assert.equal(calm.escalation, undefined);
  console.log("escalate on disagreement, USD cap: 7 checks ok");
}
{
  // Spend cap fails closed: every ask carries a price ceiling, and failed attempts count toward the budget.
  const seenMax = []; let calls = 0;
  const flaky = async (a) => { calls++; seenMax.push(a.maxAmount); if (a.minerId === "2") throw new Error("fetch failed"); return ask(a); };
  const r = await secondOpinion({ intent: "X", params: {} }, { ask: flaky, ranked: async () => [{ id: "3" }, { id: "1" }, { id: "2" }, { id: "4" }, { id: "5" }], escalate: true, maxUsd: 0.03, maxAsks: 5 });
  assert.ok(seenMax.every((m) => m === 10000n), "each ask is capped at $0.01");
  assert.equal(calls, 3, "two asks, then the failed third uses up the $0.03 cap: no fourth");
  assert.equal(r.escalation.why, "budget reached");
  console.log("spend cap counts failed attempts: 3 checks ok");
}

// Independence by source, not only by operator (adopted from Gainsay's upstream screening).
{
  const espnA = { home_score: 2, source: "https://www.espn.com/soccer/match/_/gameId/1" };
  const espnB = { home_score: 2, sources: ["https://site.api.espn.com/apis/v2/scoreboard"] };
  const of = { home_score: 2, source: "https://raw.githubusercontent.com/openfootball/football.json/master/2024-25/de.1.json" };
  assert.deepEqual([...upstreams(espnA)], ["espn.com"]);
  assert.deepEqual([...upstreams({ provider: "ESPN", note: "a long sentence that is prose, not a provider name at all" })], ["espn"]);
  assert.deepEqual([...upstreams({ data: { evidence: "see https://fred.stlouisfed.org/series/SP500 for the close" } })], ["stlouisfed.org"], "nested evidence URLs count");
  assert.equal(independence(espnA, espnB).level, "operator, shared upstream", "two relays of ESPN");
  assert.deepEqual(independence(espnA, espnB).shared, ["espn.com"]);
  assert.equal(independence(espnA, of).level, "operator and source");
  assert.equal(independence(espnA, { home_score: 2 }).level, "operator", "one side names no source");
  console.log("source independence: 7 checks ok");
}

// Registry endpoints stand in for sources an answer does not state.
{
  const cg = independence({ price_usd: 97000 }, { price_usd: 97010 }, "api.coingecko.com", "pro-api.coingecko.com");
  assert.equal(cg.level, "operator, shared upstream", "two CoinGecko wrappers on different operators");
  assert.deepEqual(cg.basis, { a: "registry endpoint", b: "registry endpoint" });
  assert.equal(independence({ price_usd: 1 }, { price_usd: 1 }, "api.coingecko.com", "api.kraken.com").level, "operator and source");
  assert.equal(independence({ source: "https://espn.com/x" }, { price: 1 }, "a.example.com", "api.espn.com").level, "operator, shared upstream", "stated source on one side, endpoint on the other");
  assert.equal(independence({ x: 1 }, { x: 1 }).level, "operator", "nothing known");
  console.log("registry endpoints as sources: 5 checks ok");
}

// Hosting platforms are a miner's own server, not a data source.
{
  assert.equal(independence({ p: 1 }, { p: 1 }, "a.workers.dev", "b.workers.dev").level, "operator", "two Cloudflare workers are not a shared upstream");
  assert.equal(independence({ p: 1 }, { p: 1 }, "x.sslip.io", "api.coingecko.com").level, "operator", "one side unknown");
  assert.equal(independence({ p: 1 }, { p: 1 }, "203.0.113.7", "203.0.113.7").level, "operator", "a bare IP says nothing about the source");
  console.log("hosting platforms ignored: 3 checks ok");
}

// Identical precise values mean one feed relayed twice, even when nothing names the source.
{
  const { fingerprint } = await import("./second.mjs");
  assert.deepEqual(fingerprint({ price_usd: 97234.18 }, { price_usd: 97234.18 }), [{ field: "price_usd", value: 97234.18 }]);
  assert.deepEqual(fingerprint({ temperature_c: 27 }, { temperature_c: 27 }), [], "round values agree by chance");
  assert.deepEqual(fingerprint({ p: 97234.18 }, { p: 97234.2 }), [], "different rounding: independent");
  assert.equal(fingerprint({ d: { gas: 0.000412 } }, { d: { gas: 0.000412 } }).length, 1, "nested and tiny");
  assert.equal(independence({ price_usd: 97234.18 }, { price_usd: 97234.18 }).level, "operator, identical values");
  assert.equal(independence({ price_usd: 97234.18 }, { price_usd: 97234.18 }, "api.coingecko.com", "api.coingecko.com").level, "operator, shared upstream", "named upstream wins, fingerprint attached");
  assert.equal(independence({ price_usd: 97234.18, source: "https://kraken.com" }, { price_usd: 97230.5, source: "https://coinbase.com" }).level, "operator and source");
  console.log("value fingerprint: 7 checks ok");
}

// A hostile, deeply nested answer must not blow the stack.
{
  const { fingerprint } = await import("./second.mjs");
  let deep = { v: 1.2345 }; for (let i = 0; i < 100_000; i++) deep = { x: deep };
  assert.deepEqual(fingerprint(deep, deep), [], "depth-capped, no throw");
  const wide = Object.fromEntries(Array.from({ length: 10_000 }, (_, i) => [`k${i}`, i + 0.12345]));
  assert.ok(fingerprint(wide, wide).length <= 200, "field count capped");
  console.log("fingerprint bounds: 2 checks ok");
}

// Agreeing numbers come back with their width.
{
  const { band } = await import("./second.mjs");
  assert.deepEqual(band({ price_usd: 100.2, n: "x" }, { price_usd: 100 }), { price_usd: { low: 100, high: 100.2, mid: 100.1 } });
  assert.deepEqual(band({ a: { t: 20 } }, { a: { t: 21 } }), { "a.t": { low: 20, high: 21, mid: 20.5 } });
  console.log("answer band: 2 checks ok");
}

{
  const { minerStatus } = await import("./reputation.mjs");
  assert.equal(minerStatus({ right: 13, wrong: 0 }), "ok");
  assert.equal(minerStatus({ right: 6, wrong: 2 }), "watch");
  assert.equal(minerStatus({ right: 0, wrong: 7 }), "over_budget");
  const nr = [{ id: "1" }, { id: "2" }, { id: "3" }];
  const rep2 = [{ minerId: "1", answered: 9, score: 0.9, right: 9, wrong: 0, status: "over_budget" }, { minerId: "2", answered: 9, score: 0.5, status: "watch" }, { minerId: "3", answered: 9, score: 0.1, status: "ok" }];
  assert.deepEqual(order(nr, rep2).map((m) => m.id), ["3", "2", "1"], "ok before watch before over budget, whatever the score");
  console.log("watch and error budget: 4 checks ok");
}

{
  const { withPins } = await import("./second.mjs");
  const ranked = [{ id: "1" }, { id: "2" }];
  const listing = [{ id: "6194", slug: "truvian" }, { id: "9", slug: "x" }, { id: "7", compatible: false }];
  assert.deepEqual(withPins(ranked, listing, ["6194"]).map((m) => m.id), ["1", "2", "6194"], "a pinned miner the leaderboard has not scored yet is added from the listing");
  assert.deepEqual(withPins(ranked, listing, ["7"]).map((m) => m.id), ["1", "2"], "never one the node marks incompatible");
  assert.deepEqual(withPins(ranked, listing, ["2"]).map((m) => m.id), ["1", "2"], "no duplicate when already ranked");
  assert.deepEqual(order(withPins(ranked, listing, ["6194"]), [], [], ["6194"]).map((m) => m.id)[0], "6194", "and the pin then puts it first");
  console.log("pins from the listing: 4 checks ok");
}
