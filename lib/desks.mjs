// Takar chain desks: the decisions behind three Season II use cases, kept pure so they test offline.
//   #47 validators: missed attestations, their cause, and what they cost
//   #51 stablecoins: reserve cover, peg, exit liquidity, and what a treasury should do
//   #54 settlements: route cost, and whether each cross-chain settlement is complete and consistent
// Telegraph answers are never averaged: each figure is checked against what Takar reads from the chain itself.

const GWEI = 1e9;
export const EPOCHS_PER_DAY = 225; // 32 slots x 12 s

// ---------- #47 validators ----------

/**
 * One validator's attestation result for an epoch, against the ideal reward for its effective balance.
 * Causes follow from which votes earned nothing: all three = offline, target+head = late, head only = slow head vote.
 */
export function attestationIncident(v, actual, ideal) {
  if (!/^active/.test(v.status)) return { index: v.index, status: v.status, cause: "not active", shortfallGwei: 0 };
  if (v.slashed) return { index: v.index, status: v.status, cause: "slashed", shortfallGwei: sum(ideal) - sum(actual) };
  const missed = ["source", "target", "head"].filter((k) => Number(actual[k]) <= 0 && Number(ideal[k]) > 0);
  const cause = !missed.length ? null : missed.length === 3 ? "offline: no attestation included" : missed.includes("target") ? "late attestation: target missed" : "slow head vote";
  return { index: v.index, status: v.status, missed, cause, shortfallGwei: Math.max(0, sum(ideal) - sum(actual)) };
}
const sum = (r) => ["head", "target", "source", "inactivity"].reduce((s, k) => s + Number(r?.[k] ?? 0), 0);

/** Ideal rewards are given per effective balance; pick the row for this validator. */
export const idealFor = (ideals, effectiveBalance) => ideals.find((r) => String(r.effective_balance) === String(effectiveBalance)) ?? null;

/** What a shortfall costs: per epoch, per day if it persists, a year at that rate. ETH and USD. */
export function exposure(shortfallGwei, ethUsd) {
  const eth = shortfallGwei / GWEI;
  const day = eth * EPOCHS_PER_DAY;
  return { epochEth: eth, dayEth: day, yearEth: day * 365, epochUsd: eth * ethUsd, dayUsd: day * ethUsd, yearUsd: day * 365 * ethUsd };
}

/** A paid answer against the beacon chain: within 1 gwei is the same effective balance. */
export function againstChain(answer, chain, field, tol = 0) {
  const a = Number(answer?.[field]);
  if (!Number.isFinite(a)) return { state: "no answer" };
  return Math.abs(a - Number(chain)) <= tol ? { state: "matches chain", value: a } : { state: "contradicts chain", value: a, chain: Number(chain), off: a - Number(chain) };
}

// ---------- #51 stablecoins ----------

export const PEG_BAND = 0.005; // 50 bps off $1 is a depeg for a treasury

/**
 * One stablecoin's risk from what was checked. Every reason says which check produced it.
 * REDUCE: reserves below supply or the peg broken. WATCH: a check could not be confirmed. HOLD: all confirmed.
 */
export function stablecoinRisk({ symbol, supplyChain, supplyAnswers = [], reserve = null, reserveWhy = null, pegs = [], exitUsd = null }) {
  const reasons = [];
  let level = 0; // 0 HOLD, 1 WATCH, 2 REDUCE
  const bump = (l, why) => { level = Math.max(level, l); reasons.push(why); };
  const peg = pegs.length ? pegs.reduce((s, p) => s + p, 0) / pegs.length : null; // ponytail: only reported, decisions use each price
  for (const p of pegs) if (Math.abs(p - 1) > PEG_BAND) bump(2, `price ${p.toFixed(4)} is outside $1 ± ${PEG_BAND * 100}%`);
  if (pegs.length < 2) bump(1, "fewer than two independent prices");
  else if (Math.abs(pegs[0] - pegs[1]) > PEG_BAND / 2) bump(1, `the two prices differ by ${(Math.abs(pegs[0] - pegs[1]) * 1e4).toFixed(0)} bps`);
  const cover = reserve != null && supplyChain ? reserve / supplyChain : null;
  // Reserves back every chain, Takar reads one: reserve below the Ethereum supply alone proves a shortfall; above it proves nothing more.
  if (cover == null) bump(1, reserveWhy ?? "no attested reserve to compare with supply");
  else if (cover < 1) bump(2, `attested reserve is only ${(cover * 100).toFixed(1)}% of the supply on Ethereum alone`);
  const wrong = supplyAnswers.filter((a) => a != null && Math.abs(a / supplyChain - 1) > 0.02);
  if (wrong.length) bump(1, `${wrong.length} paid supply answer(s) differ from the chain by more than 2% (often all-chain vs Ethereum-only)`);
  return { symbol, action: ["HOLD", "WATCH", "REDUCE"][level], peg, cover, exitUsd, reasons };
}

/**
 * A treasury's positions against each coin's risk. Exit capacity: how much of the position the checked pool
 * could absorb (its USD depth), the honest upper bound when the issuer's redemption window is closed.
 */
export function treasury(positions, risks) {
  const by = new Map(risks.map((r) => [r.symbol, r]));
  const rows = positions.map((p) => {
    const r = by.get(p.symbol) ?? { action: "WATCH", reasons: ["not checked"], exitUsd: null };
    const exitShare = r.exitUsd ? Math.min(1, r.exitUsd / p.usd) : null;
    return { ...p, action: r.action, reasons: r.reasons, exitShare };
  });
  const total = rows.reduce((s, r) => s + r.usd, 0);
  const atRisk = rows.filter((r) => r.action !== "HOLD").reduce((s, r) => s + r.usd, 0);
  return { total, atRisk, atRiskShare: total ? atRisk / total : 0, rows };
}

/**
 * Reserve figures arrive in whole units from some miners and micro-units from others (the schema says micro).
 * Put each in whole units against the supply it backs, then call them agreed only within 0.5% of each other.
 */
export function reservesAgree(values, supply) {
  const whole = values.filter((v) => Number.isFinite(v) && v > 0).map((v) => (v > supply * 1e3 ? v / 1e6 : v));
  // Any two independent figures that agree settle it; a third bought on disagreement (escalation) can be that second.
  for (let i = 0; i < whole.length; i++) for (let j = i + 1; j < whole.length; j++) {
    const [a, b] = [whole[i], whole[j]];
    if (Math.abs(a - b) <= 0.005 * Math.max(a, b)) return { agreed: Math.min(a, b), whole, pair: [i, j] };
  }
  return { agreed: null, whole };
}

// ---------- #54 settlements ----------

/** Quotes for the same swap: best first, each with its cost against the best, in basis points. */
export function routeCompare(quotes) {
  const ok = quotes.filter((q) => Number.isFinite(q.amountOut) && q.amountOut > 0).sort((a, b) => b.amountOut - a.amountOut);
  const best = ok[0]?.amountOut;
  return ok.map((q) => ({ ...q, behindBps: best ? +(((best - q.amountOut) / best) * 1e4).toFixed(2) : null }));
}

/**
 * A Sepolia decision and its Solana mirror, from what both chains say now.
 * complete: both settled, same split. incomplete: one side still waiting. inconsistent: amounts or tx differ.
 */
export function reconcileLeg({ caseId, sepolia, solanaOpen, solanaSettle }) {
  const sep = sepolia?.state === "settled";
  if (!solanaOpen) return { caseId, state: "not mirrored", why: "no Solana lock for this case" };
  if (!solanaSettle?.confirmed && !sep) return { caseId, state: "incomplete", why: `Sepolia ${sepolia?.state ?? "unknown"}, funds locked on Solana: nothing should move until Sepolia settles` };
  if (!solanaSettle?.confirmed && sep) return { caseId, state: "incomplete", why: "Sepolia settled but Solana has not paid: the mirror is behind" };
  if (solanaSettle && !sep) return { caseId, state: "inconsistent", why: "Solana paid out but Sepolia has not settled" };
  // A split Takar could not read is not evidence of a mismatch.
  if (sepolia.toSupplier == null) return { caseId, state: "unverified", why: "Sepolia settled, but its Settled event could not be read this run" };
  const diffs = [];
  if (String(solanaSettle.toSupplier) !== String(sepolia.toSupplier)) diffs.push(`supplier ${solanaSettle.toSupplier} vs ${sepolia.toSupplier}`);
  if (String(solanaSettle.toBuyer) !== String(sepolia.toBuyer)) diffs.push(`buyer ${solanaSettle.toBuyer} vs ${sepolia.toBuyer}`);
  if (sepolia.tx && solanaSettle.sepoliaTx && solanaSettle.sepoliaTx.toLowerCase() !== sepolia.tx.toLowerCase()) diffs.push("memo names another Sepolia tx");
  return diffs.length ? { caseId, state: "inconsistent", why: diffs.join("; ") } : { caseId, state: "complete", why: "same split on both chains, memo names the Sepolia settlement" };
}
