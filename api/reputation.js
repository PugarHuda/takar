// GET /api/reputation?intent=EVENT_OUTCOME_RESOLUTION_GENERAL[&attester=0x...]
// GET /api/reputation?format=svg&intent=X&miner=ID   a README badge of that miner's record
//
// Which miner to ask: Telegraph miners for an intent, ranked by the open EAS
// record of how their answers held up (Wilson lower bound of accuracy; honest
// abstentions are coverage, not error). Free, read-only.
import { readAttestations, rank, attesterWeights, withdrawnSignals, badgeText } from "../lib/reputation.mjs";
import { badge } from "../lib/minerreport.mjs";
import { SCHEMA_UID } from "./second-opinion.js";

let cache = { at: 0, atts: [] };

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Content-Type", "application/json");
  const intent = req.query?.intent ? String(req.query.intent) : undefined;
  const attester = req.query?.attester ? String(req.query.attester) : undefined;
  if (intent && !/^[A-Z][A-Z0-9_]{2,80}$/.test(intent)) return res.status(400).json({ error: "bad intent name" });
  if (attester && !/^0x[0-9a-fA-F]{40}$/.test(attester)) return res.status(400).json({ error: "bad attester address" });
  const halfLifeDays = req.query?.halfLife != null ? Number(req.query.halfLife) : undefined;
  if (halfLifeDays !== undefined && !(halfLifeDays > 0 && halfLifeDays <= 365)) return res.status(400).json({ error: "halfLife: days, 0 < n <= 365" });
  try {
    if (Date.now() - cache.at > 5 * 60_000) cache = { at: Date.now(), atts: await readAttestations(SCHEMA_UID), withdrawn: withdrawnSignals(await fetch("https://takar-telegraph.vercel.app/receipts/disputes.jsonl").then((r) => (r.ok ? r.text() : "")).catch(() => "")) };
    if (req.query?.format === "svg") { // README badge: ?format=svg&intent=X&miner=ID
      const miner = String(req.query.miner ?? "");
      if (!intent || !/^[0-9]{1,10}$/.test(miner)) { res.setHeader("Content-Type", "application/json"); return res.status(400).json({ error: "badge needs intent and a numeric miner id" }); }
      const row = rank(cache.atts, { intent, withdrawn: cache.withdrawn }).find((r) => String(r.minerId) === miner);
      res.setHeader("Content-Type", "image/svg+xml");
      res.setHeader("Cache-Control", "s-maxage=900");
      const b = badgeText(row, intent);
      return res.status(200).send(badge(b.label, b.value, b.ok));
    }
    const intents = [...new Set(cache.atts.map((a) => a.intent))];
    res.setHeader("Cache-Control", "s-maxage=300");
    return res.status(200).json({
      schema: `https://sepolia.easscan.org/schema/view/${SCHEMA_UID}`,
      attestations: cache.atts.length,
      intents,
      attester_weights: attesterWeights(cache.atts), // agreement with other attesters on shared signals; absent = no overlap yet
      disputes_upheld: cache.withdrawn.size, how_to_dispute: "Open an issue at https://github.com/PugarHuda/takar/issues with the signal hash and why the desk verdict is wrong; Takar re-checks it against the chain and records the finding in receipts/disputes.jsonl. An upheld dispute withdraws that verdict from this ranking.",
      ranking: intent ? rank(cache.atts, { intent, attesters: attester ? [attester] : undefined, halfLifeDays, withdrawn: cache.withdrawn, weights: req.query?.weighted ? attesterWeights(cache.atts) : undefined }) : undefined,
      how_to_add_evidence: "Attest to the schema on Ethereum Sepolia with (intent, minerId, signal, verdict 1 right / 2 wrong / 3 unusable / 4 wrong place / 5 abstained, truthSource). Readers can filter by attester; add &halfLife=<days> to weigh recent verdicts more, &weighted=1 to weigh attesters by their agreement with others.",
    });
  } catch (err) {
    return res.status(503).json({ error: String(err.message).slice(0, 200) });
  }
}
