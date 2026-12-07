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
  // No reward row for this epoch (e.g. activated after it): unknown, not a miss and not a loss.
  if (!actual || !Object.keys(actual).length) return { index: v.index, status: v.status, missed: [], cause: null, noRewardsData: true, shortfallGwei: 0 };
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
export function stablecoinRisk({ symbol, supplyChain, supplyAll = null, supplyAnswers = [], reserve = null, reserves = [], reserveWhy = null, oracle = null, pegs = [], exitUsd = null }) {
  const reasons = [];
  let level = 0; // 0 HOLD, 1 WATCH, 2 REDUCE
  const bump = (l, why) => { level = Math.max(level, l); reasons.push(why); };
  // The on-chain oracle (read by Takar) leads; miner prices are a second opinion against it.
  const prices = oracle != null ? [oracle, ...pegs] : pegs;
  const peg = oracle ?? (pegs.length ? pegs.reduce((s, p) => s + p, 0) / pegs.length : null);
  for (const p of prices) if (Math.abs(p - 1) > PEG_BAND) bump(2, `price ${p.toFixed(4)} is outside $1 ± ${PEG_BAND * 100}%`);
  if (prices.length < 2) bump(1, "fewer than two independent prices");
  else if (Math.abs(prices[0] - prices[1]) > PEG_BAND / 2) bump(1, `${oracle != null ? "a paid price and the Chainlink feed" : "the two prices"} differ by ${(Math.abs(prices[0] - prices[1]) * 1e4).toFixed(0)} bps`);
  // Reserves back every chain: compare with the all-chain supply when there is one, else with Ethereum's (which can only prove a shortfall).
  const base = supplyAll ?? supplyChain;
  const where = supplyAll ? "the supply on all chains" : "the supply on Ethereum alone";
  const cover = reserve != null && base ? reserve / base : null;
  if (cover == null) {
    const r = reserves.filter((v) => v > 0);
    const range = r.length && supplyAll ? `; the figures cover ${(Math.min(...r) / supplyAll * 100).toFixed(1)}–${(Math.max(...r) / supplyAll * 100).toFixed(1)}% of ${where}` : "";
    bump(1, (reserveWhy ?? "no attested reserve to compare with supply") + range);
  } else if (cover < 1) bump(2, `attested reserve is only ${(cover * 100).toFixed(1)}% of ${where}`);
  const wrong = supplyAnswers.filter((a) => a != null && Math.abs(a / supplyChain - 1) > 0.02);
  if (wrong.length) bump(1, `${wrong.length} paid supply answer(s) differ from the chain by more than 2% (often all-chain vs Ethereum-only)`);
  return { symbol, action: ["HOLD", "WATCH", "REDUCE"][level], peg, cover, coverBase: supplyAll ? "all chains" : "Ethereum", exitUsd, reasons };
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

/**
 * What size does to price: quotes for several trade sizes (each in one or more pools) become, per size,
 * the best pool, its price per unit, and how far that price is below the best price at the smallest size.
 */
export function slippageCurve(quotes) {
  const sizes = [...new Set(quotes.map((q) => q.size))].sort((a, b) => a - b);
  const best = sizes.map((size) => quotes.filter((q) => q.size === size && q.out > 0).sort((a, b) => b.out - a.out)[0]).filter(Boolean);
  const ref = best[0] ? best[0].out / best[0].size : null;
  return best.map((q) => ({ size: q.size, pool: q.pool, out: q.out, perUnit: q.out / q.size, slippageBps: ref ? +(((ref - q.out / q.size) / ref) * 1e4).toFixed(1) : null }));
}

// ---------- alerts ----------

/**
 * What a desk run changed that someone holding the position would want to hear, from the run log
 * (oldest first): a stablecoin action that moved, a paid answer that contradicted the chain, a settlement
 * leg gone inconsistent, a validator miss rate above `rateAbove`. Newest first.
 */
export function deskAlerts(log, { rateAbove = 0.05 } = {}) {
  const out = [];
  const last = {};
  for (const r of log) {
    const s = r.summary ?? {};
    if (r.desk === "stablecoins") {
      for (const [coin, act] of Object.entries(s.actions ?? {})) {
        const was = last[coin];
        if (was && was !== act) out.push({ at: r.at, desk: r.desk, file: r.file, title: `${coin}: ${was} → ${act}`, detail: (s.reasons?.[coin] ?? []).join("; ") });
        last[coin] = act;
      }
      // a miner's per-chain breakdown that contradicts Takar's own read on any chain
      for (const [coin, lines] of Object.entries(s.perChainJudged ?? {})) for (const l of lines) {
        const m = /^(\S+): (\d+) chains match, (\d+) contradict/.exec(l);
        if (m && +m[3] > 0) out.push({ at: r.at, desk: r.desk, file: r.file, title: `${coin}: miner ${m[1]}'s per-chain supply contradicts the chain on ${m[3]} chain(s)`, detail: l });
      }
    }
    if (r.desk === "validators") {
      const bad = (s.paidChecks ?? []).filter((c) => /contradicts chain/.test(c));
      if (bad.length) out.push({ at: r.at, desk: r.desk, file: r.file, title: `epoch ${s.epoch}: ${bad.length} paid answer(s) contradicted the beacon chain`, detail: bad.join("; ") });
      if (s.rate > rateAbove) out.push({ at: r.at, desk: r.desk, file: r.file, title: `epoch ${s.epoch}: ${(s.rate * 100).toFixed(1)}% of validators missed`, detail: JSON.stringify(s.causes ?? {}) });
    }
    if (r.desk === "settlements" && s.legs?.inconsistent > 0) out.push({ at: r.at, desk: r.desk, file: r.file, title: `${s.legs.inconsistent} cross-chain settlement(s) inconsistent`, detail: "Sepolia and Solana disagree on a split" });
  }
  return out.reverse();
}

// A miner's per-chain supply (Truvian 6194 puts it on the signal record as payload.response.by_chain)
// against Takar's own read of the Ethereum contract. The other chains are listed, not judged: Takar
// reads only Ethereum itself.
export function perChain(byChain, supplyEthereum, tol = 0.001) {
  if (!byChain || typeof byChain !== "object") return null;
  const chains = Object.fromEntries(Object.entries(byChain).map(([k, v]) => [k.toLowerCase(), Number(v)]).filter(([, v]) => Number.isFinite(v)));
  const eth = chains.ethereum;
  return { chains, ethereum: eth == null ? "not reported" : Math.abs(eth / supplyEthereum - 1) <= tol ? "matches chain" : "contradicts chain", sum: Object.values(chains).reduce((s, v) => s + v, 0) };
}

// Confidence per figure, borrowed from Bloomberg's BVAL score: how many independent sources agree with the
// reference figure (Takar's own chain read when there is one). sources: [{ source, value }]; the first is
// the reference. high: three or more agree; medium: two; low: only the reference, or nothing.
export function confidence(sources, tol = 0.005) {
  const ok = sources.filter((s) => Number.isFinite(Number(s.value)));
  if (!ok.length) return { level: "none", agreeing: 0, of: 0, sources: [] };
  const ref = Number(ok[0].value);
  const agree = ok.filter((s) => ref === 0 ? Number(s.value) === 0 : Math.abs(Number(s.value) / ref - 1) <= tol);
  const n = agree.length;
  return { level: n >= 3 ? "high" : n === 2 ? "medium" : "low", agreeing: n, of: ok.length, sources: agree.map((s) => s.source) };
}
