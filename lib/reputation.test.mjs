// Reputation rules, no network.  node lib/reputation.test.mjs
import assert from "node:assert/strict";
import { fromScorecard, fromFleet, fromDesks, dedupe, rank, wilson, decodeRow, VERDICT, badgeText } from "./reputation.mjs";

const S = (n) => "0x" + String(n).padStart(64, "0");
const card = { rows: [
  { market: { resolution: "YES", url: "https://manifold.markets/a" }, verification: { attempts: [
    { miner: { id: "1" }, outcome: "yes", signal: S(1) }, { miner: { id: "2" }, outcome: "no", signal: S(2) },
    { miner: { id: "3" }, outcome: "unresolved", signal: S(3) }, { miner: { id: "4" }, outcome: "unreadable", signal: S(4) },
    { miner: { id: "5" }, outcome: "yes", signal: null } ] } },
  { market: { resolution: "MKT" }, verification: { attempts: [{ miner: { id: "1" }, outcome: "yes", signal: S(9) }] } } ] };
const recs = fromScorecard(card);
assert.deepEqual(recs.map((r) => [r.minerId, r.verdict]), [["1", VERDICT.right], ["2", VERDICT.wrong], ["3", VERDICT.abstained], ["4", VERDICT.unusable]], "no signal or no clear resolution, no record");
const fleet = fromFleet([{ unit: "d1", location: "Bandung", unusableMiners: [{ intent: "STORM_ALERT_GENERAL", miner: { id: "37007" }, signal: S(7), why: "answered for another place (Kerman, Iran)" }, { intent: "STORM_ALERT_GENERAL", miner: { id: "37004" }, signal: S(8), why: "missing a required field" }] }]);
assert.deepEqual(fleet.map((r) => r.verdict), [VERDICT.wrong_place, VERDICT.unusable]);
assert.equal(dedupe([...recs, recs[0]], new Set([S(2)])).length, 3, "one record per signal, skip what is attested");

const att = (minerId, verdict, attester = "0xA") => ({ intent: "X", minerId, verdict, attester });
const r = rank([att("1", 1), att("1", 1), att("1", 1), att("2", 1), att("2", 2), att("3", 5), att("3", 5), att("3", 1), att("9", 1, "0xB")], { intent: "X", attesters: ["0xa"] });
assert.deepEqual(r.map((m) => m.minerId), ["1", "3", "2"], "more evidence ranks higher; abstaining does not cost accuracy; other attesters filtered out");
assert.equal(r.find((m) => m.minerId === "3").coverage, 0.333);
assert.ok(wilson(1, 1) < wilson(10, 10), "one lucky answer does not beat a long record");
assert.equal(wilson(0, 0), 0);
const row = decodeRow({ id: "u", attester: "0xA", time: 1, decodedDataJson: JSON.stringify([{ name: "intent", value: { value: "X" } }, { name: "minerId", value: { value: { type: "BigNumber", hex: "0x0135a1ad" } } }, { name: "signal", value: { value: S(1) } }, { name: "verdict", value: { value: 2 } }, { name: "truthSource", value: { value: "t" } }]) });
assert.equal(row.minerId, "20292013"); assert.equal(row.verdict, 2);
console.log("reputation rules: 11 checks ok");
// Sanctions screens against a known answer.
{
  const { fromScreens } = await import("./reputation.mjs");
  const h = (n) => "0x" + String(n).repeat(64).slice(0, 64);
  const truth = { "Bank Rossiya": { listed: true, source: "OFAC SDN 16681" } };
  const row = (minerId, result, n) => ({ intent: "SANCTIONS_SCREENING_MATCH_GENERAL", params: { name: "Bank Rossiya" }, minerId, signalHash: h(n), resultShape: "intent", result });
  const v = fromScreens([row("1", { matched: true }, 1), row("2", { matched: null }, 2), row("3", { matched: false, lists: ["UN SC"] }, 3), row("4", { matched: false }, 4), { ...row("5", {}, 5), params: { name: "Unknown Co" } }], truth).map((r) => r.verdict);
  assert.deepEqual(v, [1, 3, 4, 2], "right, unusable, wrong place (UN list only), wrong; unknown names skipped");
  console.log("sanctions evidence: 1 check ok");
}
{
  const { rank } = await import("./reputation.mjs");
  const a = (attester, minerId, verdict) => ({ attester, minerId, verdict, intent: "I" });
  const atts = [a("0xA", "1", 1), a("0xA", "1", 1), a("0xB", "1", 2), a("0xB", "1", 2), a("0xB", "1", 2)];
  const flat = rank(atts, { intent: "I" })[0], weighted = rank(atts, { intent: "I", weights: { "0xb": 0.2 } })[0];
  assert.equal(flat.wrong, 3); assert.ok(Math.abs(weighted.wrong - 0.6) < 1e-9, "a low-weight attester counts for less");
  assert.ok(weighted.score > flat.score);
  console.log("attester weights: 3 checks ok");
}

// The indexer drops sockets on big pages: readAttestations retries with a smaller page.
{
  const { readAttestations } = await import("./reputation.mjs");
  let calls = 0;
  const row = (i) => ({ id: "0x" + i, attester: "0xa", recipient: "0xb", time: i, revoked: false, decodedDataJson: JSON.stringify([{ name: "intent", value: { value: "X" } }, { name: "minerId", value: { value: "1" } }, { name: "signal", value: { value: "0x" + i } }, { name: "verdict", value: { value: 1 } }, { name: "truthSource", value: { value: "t" } }]) });
  const fake = async (_u, init) => {
    calls++;
    const { t, s } = JSON.parse(init.body).variables;
    if (calls === 1) throw new TypeError("terminated");
    const total = 30;
    const rows = Array.from({ length: Math.max(0, Math.min(t, total - s)) }, (_, k) => row(s + k));
    return { ok: true, json: async () => ({ data: { attestations: rows } }) };
  };
  const got = await readAttestations("0xs", { fetchImpl: fake, page: 200 });
  assert.equal(got.length, 30, "all rows after one dropped socket");
  console.log("indexer retry: 1 check ok");
}

{
  const H = (n) => "0x" + String(n).repeat(64).slice(0, 64);
  const got = fromDesks({ rows: [
    { intent: "VALIDATOR_PERFORMANCE_VERIFY_GENERAL", truth: "beacon", miner: "6204", signal: H(1), ok: false, why: "validator 206: 32 ETH vs chain 314 ETH" },
    { intent: "VALIDATOR_PERFORMANCE_VERIFY_GENERAL", truth: "beacon", miner: "6255", signal: H(2), ok: true, why: null },
    { intent: "OPTIMAL_EXECUTION_ROUTE_GENERAL", truth: "quote", miner: "3791", signal: H(3), ok: false, why: "no usable answer in the intent's shape" },
    { intent: "OPTIMAL_EXECUTION_ROUTE_GENERAL", truth: "quote", miner: "3797", signal: null, ok: false, why: "503: no_compatible_miner" },
  ] });
  assert.deepEqual(got.map((r) => r.verdict), [VERDICT.wrong, VERDICT.right, VERDICT.unusable], "desk verdicts: wrong, right, unusable; no signal = no evidence");
  assert.match(got[0].truthSource, /beacon; validator 206/);
  console.log("desk evidence: 2 checks ok");
}

{ // recency: with a half-life, a miner that was wrong long ago and right lately overtakes one that was right long ago and wrong lately
  const now = 1_800_000_000, day = 86400, t = (d) => now - d * day;
  const atts = [
    ...[30, 30, 30, 30].map((d) => ({ intent: "R", minerId: "old-bad", verdict: 2, attester: "0xA", time: t(d) })),
    ...[1, 1, 1, 1].map((d) => ({ intent: "R", minerId: "old-bad", verdict: 1, attester: "0xA", time: t(d) })),
    ...[30, 30, 30, 30].map((d) => ({ intent: "R", minerId: "new-bad", verdict: 1, attester: "0xA", time: t(d) })),
    ...[1, 1, 1, 1].map((d) => ({ intent: "R", minerId: "new-bad", verdict: 2, attester: "0xA", time: t(d) })),
  ];
  const flat = rank(atts, { intent: "R", now });
  assert.equal(flat[0].score, flat[1].score, "no half-life: both 4 right, 4 wrong");
  const recent = rank(atts, { intent: "R", halfLifeDays: 7, now });
  assert.equal(recent[0].minerId, "old-bad", "7-day half-life: the miner right lately ranks first");
  assert.ok(recent[0].score > recent[1].score);
  console.log("recency half-life: 2 checks ok");
}

{ // attester weights from agreement on shared signals
  const { attesterWeights } = await import("./reputation.mjs");
  const a = (attester, signal, verdict) => ({ intent: "W", minerId: "1", attester, signal, verdict });
  const atts = [];
  for (let i = 0; i < 20; i++) atts.push(a("0xA", "s" + i, 1), a("0xB", "s" + i, 1), a("0xC", "s" + i, i < 4 ? 1 : 2));
  atts.push(a("0xD", "lonely", 1));
  const w = attesterWeights(atts);
  assert.ok(w["0xa"] > w["0xc"] && w["0xb"] > w["0xc"], "the attester that disagrees with the others weighs less");
  assert.equal(w["0xd"], undefined, "no overlap: no weight (rank treats it as 1)");
  console.log("attester weights: 2 checks ok");
}

{
  const { withdrawnSignals, rank } = await import("./reputation.mjs");
  const S1 = "0x" + "a".repeat(64), S2 = "0x" + "b".repeat(64);
  const w = withdrawnSignals([JSON.stringify({ signal: S1, finding: "upheld" }), JSON.stringify({ signal: S2, finding: "rejected" }), "not json"].join("\n"));
  assert.deepEqual([...w], [S1]);
  const atts = [{ intent: "X", minerId: "1", signal: S1, verdict: 2, attester: "0x1" }, { intent: "X", minerId: "1", signal: S2, verdict: 2, attester: "0x1" }];
  assert.equal(rank(atts, { intent: "X" })[0].wrong, 2);
  assert.equal(rank(atts, { intent: "X", withdrawn: w })[0].wrong, 1, "an upheld dispute stops counting");
  console.log("disputes: 3 checks ok");
}

{
  assert.deepEqual(badgeText({ right: 12, wrong: 1, status: "ok" }, "TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL"), { label: "takar token total supply verify", value: "12 right / 1 wrong", ok: true });
  assert.deepEqual(badgeText({ right: 1, wrong: 4, status: "over_budget" }, "X"), { label: "takar x", value: "1 right / 4 wrong · over budget", ok: false });
  assert.equal(badgeText(null, "X").value, "no record");
  console.log("badge: 3 checks ok");
}

{
  const { badge } = await import("./minerreport.mjs");
  const b = badgeText(null, '<script>"x');
  assert.doesNotMatch(badge(b.label, b.value, b.ok), /<script>|"x/, "the badge escapes what it prints");
  console.log("badge escaping: 1 check ok");
}
