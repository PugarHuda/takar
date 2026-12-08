// "Why did my miner score 0?" One page per Telegraph miner: the scorer's own numbers
// (anjoman explorer), its spot checks, and the open EAS record of how its answers held
// up when someone paid for them. Pure functions here; the fetching is in api/miner.js.

/**
 * scores: explorer rows {epoch_id, intent_id, score, rank, failure_reason}
 * checks: spot-check rows {epoch_id, intent_id, passed}
 * statuses: {intent_id, status, reason}
 * evidence: rank() rows for this miner, one per intent
 */
export function minerReport({ scores = [], checks = [], statuses = [], evidence = [], minerId = null, snapshots = [], epochs = [] }) {
  // The window before an epoch's score: from the previous epoch's last score to this one.
  const windowOf = (r) => { const prev = epochs.find((e) => e.epoch_id === r.epoch_id - 1); return prev && r.scored_at ? [prev.last_scored_at, r.scored_at] : null; };
  const reachedFor = (r) => { const w = minerId != null && windowOf(r); return w ? reachedInWindow(snapshots, minerId, w[0], w[1]) : null; };
  const intents = [...new Set([...scores.map((s) => s.intent_id), ...statuses.map((s) => s.intent_id), ...evidence.map((e) => e.intent)])].filter(Boolean);
  return intents.map((intent) => {
    const rows = scores.filter((s) => s.intent_id === intent).sort((a, b) => b.epoch_id - a.epoch_id);
    const spot = checks.filter((c) => c.intent_id === intent);
    const status = statuses.find((s) => s.intent_id === intent);
    const ev = evidence.find((e) => e.intent === intent);
    // Near-zero counts too: the scorer leaves 0.001-0.002 where it would otherwise leave 0.
    const silentZeros = rows.filter((r) => Number(r.score) < 0.01 && !r.failure_reason);
    const flags = [];
    if (status && status.status !== "online") flags.push(`node lists it as ${status.status}${status.reason ? `: ${status.reason}` : ""}`);
    // The request counter only explains a 0 if it moves when the miner scores well; if good epochs also show 0 requests, it says nothing.
    const good = rows.filter((r) => Number(r.score) >= 0.01 && reachedFor(r) != null);
    const counterInformative = good.length > 0 && good.filter((r) => reachedFor(r).requests > 0).length * 2 >= good.length;
    const unrouted = counterInformative ? silentZeros.filter((r) => reachedFor(r)?.requests === 0).map((r) => r.epoch_id) : [];
    if (unrouted.length) flags.push(`epoch(s) ${unrouted.join(", ")} scored 0 while the node's own request counter for this miner did not move in the window before scoring: no request reached it, so the 0 is not about its answers`);
    if (silentZeros.length) flags.push(`${silentZeros.length} epoch(s) scored 0 or under 0.01 with no failure reason. Check whether a graded ask reached your endpoint in the window before each scored_at; if none did, it was not routed, not answered badly (telegraphprotocol/bounties#225).`);
    const failedSpot = spot.filter((c) => !c.passed).length;
    if (failedSpot) flags.push(`${failedSpot} of ${spot.length} spot checks failed`);
    if (ev && ev.wrong + ev.unusable > ev.right) flags.push(`paid answers held up less often than not (${ev.right} right, ${ev.wrong} wrong, ${ev.unusable} unusable)`);
    const pick = (r) => (r ? { epoch: r.epoch_id, score: Number(r.score), rank: r.rank } : null);
    return {
      intent,
      status: status?.status ?? null,
      latest: pick(rows[0]),
      best: pick(rows.reduce((b, r) => (!b || Number(r.score) > Number(b.score) ? r : b), null)),
      epochs: rows.slice(0, 12).map((r) => ({ epoch: r.epoch_id, score: Number(r.score), rank: r.rank, reason: r.failure_reason || null, requests_in_window: reachedFor(r)?.requests ?? null })),
      spot_checks: { run: spot.length, failed: failedSpot },
      paid_record: ev ? { right: ev.right, wrong: ev.wrong, unusable: ev.unusable, abstained: ev.abstained, score: ev.score } : null,
      flags,
    };
  });
}

/** A small shields-style SVG: "telegraph | <intent short> <score> · paid <r>/<n>". */
export function badge(label, value, ok = true) {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const w = (s) => 10 + String(s).length * 6.5; // ponytail: monospace-ish width estimate, no font metrics
  const a = w(label), b = w(value);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${a + b}" height="20" role="img" aria-label="${esc(label)}: ${esc(value)}"><title>${esc(label)}: ${esc(value)}</title><rect width="${a}" height="20" fill="#444"/><rect x="${a}" width="${b}" height="20" fill="${ok ? "#2b7a4b" : "#a3472a"}"/><g fill="#fff" font-family="Verdana,DejaVu Sans,sans-serif" font-size="11"><text x="${a / 2}" y="14" text-anchor="middle">${esc(label)}</text><text x="${a + b / 2}" y="14" text-anchor="middle">${esc(value)}</text></g></svg>`;
}

/**
 * Did any request reach this miner between two times? From the node's own counter
 * (total_requests_served) in the nearest snapshots around the window. Null if the
 * snapshots do not bracket it.
 */
export function reachedInWindow(snapshots, id, from, to) {
  const t = (x) => Date.parse(x);
  const before = snapshots.filter((s) => t(s.at) <= t(from)).at(-1);
  const after = snapshots.find((s) => t(s.at) >= t(to));
  if (!before || !after) return null;
  const a = before.served[String(id)] ?? 0, b = after.served[String(id)] ?? 0;
  return { from: before.at, to: after.at, requests: b - a };
}
