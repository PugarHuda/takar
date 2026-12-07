// Takar Ledger of miner reputation: an open, on-chain record of how Telegraph
// miners actually did, written as EAS attestations on Ethereum Sepolia.
//
// Why: every team on Telegraph ends up building its own cross-check because the
// ranked route sends questions to the wrong specialist (Gold Rush), treats a named
// miner as a hint (Ballast), or returns a top-ranked answer that is plainly wrong
// (FX_NOW). One shared, public record of "this miner answered this and was right /
// wrong / unusable", with the Telegraph signal as evidence, saves each team that work.
//
// Anyone can attest to the schema. Readers see every attester separately, so a
// reader can trust only the attesters it chooses.
//
// Pure helpers here; scripts/attest.mjs writes, api/reputation.js serves.

export const EAS = "0xC2679fBD37d54388Ce493F1DB75320D236e1815e"; // Ethereum Sepolia
export const SCHEMA_REGISTRY = "0x0a7E2Ff54e76B8E6659aedc9103FB21c038050D0";
export const GRAPHQL = "https://sepolia.easscan.org/graphql";
export const SCHEMA = "string intent,uint256 minerId,bytes32 signal,uint8 verdict,string truthSource";
// abstained: an honest "unresolved". It is coverage, not error, and never lowers accuracy.
export const VERDICT = { right: 1, wrong: 2, unusable: 3, wrong_place: 4, abstained: 5 };
const NAME = Object.fromEntries(Object.entries(VERDICT).map(([k, v]) => [v, k]));
const HASH = /^0x[0-9a-fA-F]{64}$/;

/** Evidence from a scorecard: each miner's yes/no held against the market's own resolution. */
export function fromScorecard(card) {
  const out = [];
  for (const r of card.rows ?? []) {
    const says = r.market?.resolution === "YES" ? "yes" : r.market?.resolution === "NO" ? "no" : null;
    if (!says) continue;
    for (const a of r.verification?.attempts ?? []) {
      if (!a.miner?.id || !HASH.test(a.signal ?? "")) continue; // no signal, no evidence
      const verdict = a.outcome === says ? VERDICT.right : a.outcome === "yes" || a.outcome === "no" ? VERDICT.wrong : a.outcome === "unresolved" ? VERDICT.abstained : VERDICT.unusable;
      out.push({ intent: "EVENT_OUTCOME_RESOLUTION_GENERAL", minerId: String(a.miner.id), signal: a.signal, verdict, truthSource: r.market.url ?? "market resolution" });
    }
  }
  return out;
}

/** Evidence from fleet decisions: answers the unit could not act on, and why. */
export function fromFleet(decisions) {
  const out = [];
  for (const d of decisions) {
    for (const u of d.unusableMiners ?? []) {
      if (!u.miner?.id || !HASH.test(u.signal ?? "")) continue;
      const verdict = /another (place|country)/.test(u.why ?? "") ? VERDICT.wrong_place : VERDICT.unusable;
      out.push({ intent: u.intent, minerId: String(u.miner.id), signal: u.signal, verdict, truthSource: `takar fleet ${d.unit} at ${d.location}: ${u.why}`.slice(0, 200) });
    }
  }
  return out;
}

/**
 * Evidence from sanctions screens with a known answer (`truth`: name -> {listed, source}).
 * A null `matched` is unusable; a "not matched" from a miner that names only a list the
 * entity is not on (e.g. the UN list for an OFAC-only bank) is the wrong place, not wrong.
 */
export function fromScreens(ledgerRows, truth) {
  const out = [];
  for (const r of ledgerRows) {
    const t = truth[r.params?.name];
    if (r.intent !== "SANCTIONS_SCREENING_MATCH_GENERAL" || !t || !r.minerId || !HASH.test(r.signalHash ?? "")) continue;
    const m = r.result?.matched;
    const lists = (r.result?.lists ?? []).join(" ");
    const verdict = r.resultShape !== "intent" || m == null ? VERDICT.unusable
      : m === t.listed ? VERDICT.right
      : t.listed && lists && !/ofac|sdn/i.test(lists) ? VERDICT.wrong_place
      : VERDICT.wrong;
    out.push({ intent: r.intent, minerId: String(r.minerId), signal: r.signalHash, verdict, truthSource: t.source.slice(0, 200) });
  }
  return out;
}

/** One record per signal: the same answer is never counted twice. */
export function dedupe(records, already = new Set()) {
  const seen = new Set(already);
  return records.filter((r) => { const k = r.signal.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
}

/**
 * Per-miner standing for one intent, from decoded attestations. Ranked by the
 * Wilson lower bound of accuracy over right/wrong verdicts, so one lucky answer
 * does not outrank a long record; unusable answers count against a miner too.
 */
// Credit-watch style status from the record of right and wrong answers (unusable answers are retried, not
// counted as lies). WATCH: caught wrong at least twice and in 20% or more of judged answers; asked later.
// OVER_BUDGET (an SRE error budget): wrong in more than half of at least 3 judged answers; skipped while any
// other miner is available. Both clear by themselves as right answers accumulate.
export function minerStatus({ right = 0, wrong = 0 }) {
  const judged = right + wrong;
  if (wrong >= 3 && wrong / judged > 0.5) return "over_budget";
  if (wrong >= 2 && wrong / judged >= 0.2) return "watch";
  return "ok";
}

// Disputes, borrowed from credit bureaus (FCRA): an operator can dispute a desk verdict; Takar re-checks it
// against the chain and records the finding in receipts/disputes.jsonl. An upheld dispute withdraws every
// verdict on that signal from the ranking (the attestation stays on EAS as history, it just stops counting).
export function withdrawnSignals(disputesText) {
  const out = new Set();
  for (const l of String(disputesText ?? "").split("\n")) { try { const d = JSON.parse(l); if (d.finding === "upheld" && /^0x[0-9a-f]{64}$/i.test(d.signal)) out.add(d.signal.toLowerCase()); } catch {} }
  return out;
}

export function rank(atts, { intent, attesters, weights, halfLifeDays, withdrawn, now = Date.now() / 1000 } = {}) {
  // Optional recency: a verdict halfLifeDays old counts half, so a miner that improved is not
  // held to its old record forever. Off by default (every verdict counts 1).
  const decay = (t) => (halfLifeDays > 0 && t ? 0.5 ** (Math.max(0, now - Number(t)) / 86400 / halfLifeDays) : 1);
  const allow = attesters?.length ? new Set(attesters.map((a) => a.toLowerCase())) : null;
  // Optional weight per attester (address -> 0..1): evidence from an attester with a weaker
  // record counts for less. Unlisted attesters weigh 1. ponytail: flat weights; derive them
  // from each attester's agreement with others once there are several.
  const w = new Map(Object.entries(weights ?? {}).map(([k, v]) => [k.toLowerCase(), Math.max(0, Math.min(1, Number(v) || 0))]));
  const by = new Map();
  for (const a of atts) {
    if (intent && a.intent !== intent) continue;
    if (allow && !allow.has(String(a.attester).toLowerCase())) continue;
    if (withdrawn?.has(String(a.signal).toLowerCase())) continue; // an upheld dispute
    const m = by.get(a.minerId) ?? { minerId: a.minerId, right: 0, wrong: 0, unusable: 0, wrong_place: 0, abstained: 0, attesters: new Set() };
    m[NAME[a.verdict] ?? "unusable"] += (w.get(String(a.attester).toLowerCase()) ?? 1) * decay(a.time);
    m.attesters.add(String(a.attester).toLowerCase());
    by.set(a.minerId, m);
  }
  return [...by.values()].map((m) => {
    // Accuracy counts every answer a buyer could have acted on; abstentions are coverage.
    const n = m.right + m.wrong + m.unusable + m.wrong_place;
    return { minerId: m.minerId, right: m.right, wrong: m.wrong, unusable: m.unusable, wrong_place: m.wrong_place, abstained: m.abstained, answered: n, coverage: n + m.abstained ? +(n / (n + m.abstained)).toFixed(3) : null, attesters: m.attesters.size, score: +wilson(m.right, n).toFixed(4), status: minerStatus(m) };
  }).sort((a, b) => b.score - a.score || b.answered - a.answered);
}

/**
 * Attester weights from agreement: where two attesters judged the same signal, how often each
 * agreed with the others (Wilson lower bound). An attester with no overlap keeps weight 1, since
 * there is nothing to check it against yet. Pass the result as rank(..., { weights }).
 */
export function attesterWeights(atts) {
  const bySignal = new Map();
  for (const a of atts) if (a.signal) (bySignal.get(a.signal) ?? bySignal.set(a.signal, []).get(a.signal)).push(a);
  const tally = new Map(); // attester -> { agree, n }
  for (const group of bySignal.values()) {
    for (const a of group) for (const b of group) {
      if (a === b || String(a.attester).toLowerCase() === String(b.attester).toLowerCase()) continue;
      const k = String(a.attester).toLowerCase(), t = tally.get(k) ?? { agree: 0, n: 0 };
      t.n++; if (Number(a.verdict) === Number(b.verdict)) t.agree++;
      tally.set(k, t);
    }
  }
  return Object.fromEntries([...tally].map(([k, t]) => [k, +wilson(t.agree, t.n).toFixed(4)]));
}

/** Wilson score lower bound (95%): a cautious accuracy that grows with evidence. */
export function wilson(k, n, z = 1.96) {
  if (!n) return 0;
  const p = k / n;
  return (p + z * z / (2 * n) - z * Math.sqrt((p * (1 - p) + z * z / (4 * n)) / n)) / (1 + z * z / n);
}

/**
 * Read every attestation of the schema from the EAS indexer, decoded, page by page.
 * `attester` limits the read to one attester on the server side.
 */
export async function readAttestations(schemaId, { fetchImpl = fetch, attester, page = 200, max = 20_000 } = {}) {
  const query = `query($w: AttestationWhereInput, $t: Int, $s: Int) { attestations(where: $w, take: $t, skip: $s, orderBy: { time: asc }) { id attester recipient time revoked decodedDataJson } }`;
  const where = { schemaId: { equals: schemaId }, revoked: { equals: false }, ...(attester ? { attester: { equals: attester } } : {}) };
  const out = [];
  // The indexer sometimes drops the socket mid-body on a big page: retry, halving the page each time.
  const get = async (skip, take) => {
    for (let tries = 0; ; tries++) {
      try {
        const res = await fetchImpl(GRAPHQL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query, variables: { w: where, t: take, s: skip } }), signal: AbortSignal.timeout(30_000) });
        if (!res.ok) throw new Error(`EAS indexer ${res.status}`);
        return { rows: (await res.json())?.data?.attestations ?? [], take };
      } catch (e) {
        if (tries >= 4) throw e;
        take = Math.max(25, Math.floor(take / 2));
        await new Promise((r) => setTimeout(r, 1000 * (tries + 1)));
      }
    }
  };
  for (let skip = 0; skip < max; ) {
    const { rows, take } = await get(skip, page);
    out.push(...rows.map((r) => decodeRow(r)).filter(Boolean));
    skip += rows.length;
    if (rows.length < take) break;
  }
  return out;
}

export function decodeRow(r) {
  try {
    const f = Object.fromEntries(JSON.parse(r.decodedDataJson).map((x) => [x.name, x.value?.value]));
    const minerId = typeof f.minerId === "object" ? BigInt(f.minerId.hex ?? f.minerId).toString() : String(f.minerId);
    return { uid: r.id, attester: r.attester, time: r.time, intent: f.intent, minerId, signal: f.signal, verdict: Number(f.verdict), truthSource: f.truthSource };
  } catch { return null; }
}

/**
 * Evidence from Takar's chain desks (receipts/desks/with-without.json): each paid answer held against
 * what Takar read from the chain itself. Usable and matching = right; usable and off = wrong; unusable = unusable.
 */
export function fromDesks(audit) {
  const out = [];
  for (const r of audit?.rows ?? []) {
    if (!r.intent || !r.miner || !HASH.test(r.signal ?? "")) continue;
    const verdict = r.ok ? VERDICT.right : /unusable|no usable|shape|error|-> \d{3}:/i.test(r.why ?? "") ? VERDICT.unusable : VERDICT.wrong;
    out.push({ intent: r.intent, minerId: String(r.miner), signal: r.signal, verdict, truthSource: `takar chain desk: ${r.truth}${r.why ? `; ${r.why}` : ""}`.slice(0, 200) });
  }
  return out;
}

// A shields.io-style badge a miner operator can put in a README: its open EAS record for one intent.
// ponytail: fixed-width glyph estimate (6.5 px a character), no font metrics; fine for short labels.
export function badgeSvg(row, intent) {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const label = "takar " + String(intent ?? "").replace(/_GENERAL$/, "").toLowerCase().replace(/_/g, " ");
  const value = !row ? "no record" : `${Math.round(row.right)} right / ${Math.round(row.wrong)} wrong${row.status === "ok" ? "" : " · " + row.status.replace("_", " ")}`;
  const color = !row ? "#6b7780" : row.status === "over_budget" ? "#b33a2e" : row.status === "watch" ? "#9a6a00" : "#1e7a46";
  const lw = Math.round(label.length * 6.5 + 12), vw = Math.round(value.length * 6.5 + 12);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${lw + vw}" height="20" role="img" aria-label="${esc(label)}: ${esc(value)}"><title>${esc(label)}: ${esc(value)}</title><rect width="${lw}" height="20" fill="#38444c"/><rect x="${lw}" width="${vw}" height="20" fill="${color}"/><g fill="#fff" font-family="Verdana,DejaVu Sans,sans-serif" font-size="11"><text x="6" y="14">${esc(label)}</text><text x="${lw + 6}" y="14">${esc(value)}</text></g></svg>`;
}
