// Every miner Takar asks by id must still be listed by the node for that intent.
// On 2 Dec the node retired all YAML ids at once and asks by them failed silently;
// this check (free, no wallet) catches the next renumbering. Exit 1 on any miss.
import { NODE } from "../lib/telegraph.mjs";
import { HISTORY, SURVEY } from "../lib/goldrush.mjs";
import { TAKAR_OUTCOME_ID } from "../lib/scorecard.mjs";

// ponytail: the trade-assurance ids are repeated here (that script runs on import); keep in step.
const USED = [
  [HISTORY, "RESEARCH_QUERY_GENERAL", "Gold Rush history (NFT KING)"],
  [SURVEY, "RESEARCH_QUERY_GENERAL", "Gold Rush survey (OathCast)"],
  [TAKAR_OUTCOME_ID, "EVENT_OUTCOME_RESOLUTION_GENERAL", "Takar Outcome (ours)"],
  ["5300", "B2B_IDENTITY_ENRICHMENT_GENERAL", "identity (Counterproof)"],
  ["5298", "SANCTIONS_SCREENING_MATCH_GENERAL", "sanctions (Counterproof)"],
  ["6230", "VESSEL_TELEMETRY_VERIFY_GENERAL", "AIS (Quay)"],
  ["5047", "VESSEL_TELEMETRY_VERIFY_GENERAL", "AIS (VesselWire v2)"],
  ["4491", "INVOICE_LEDGER_RECONCILE_GENERAL", "invoice (TradeWire)"],
  ["6314", "INVOICE_LEDGER_RECONCILE_GENERAL", "invoice (Praman)"],
  ["6209", "SANCTIONS_SCREENING_MATCH_GENERAL", "sanctions (Cachet)"],
];

let bad = 0;
const missed = [];
const listed = new Map();
for (const [id, intent, who] of USED) {
  if (!listed.has(intent)) {
    const r = await fetch(`${NODE}/engine/v1/intents/${intent}`, { headers: { "User-Agent": "takar/0.1 (+telegraph hackathon s2)" } });
    listed.set(intent, r.ok ? new Map(((await r.json()).miners ?? []).map((m) => [String(m.id), m.slug])) : null);
  }
  const ids = listed.get(intent);
  const ok = ids?.has(String(id));
  if (!ok) { bad++; missed.push(`${id} ${who} on ${intent}`); }
  console.log(`${ok ? "ok  " : "MISS"} ${id} ${who} on ${intent}${ok ? ` (${ids.get(String(id))})` : ids ? "" : " (intent not readable)"}`);
}
// Tell a person, not just the CI log: the same webhook the desk alerts use.
if (bad && process.env.TAKAR_ALERT_WEBHOOK) {
  const text = [`**Takar: ${bad} miner id(s) no longer listed by the node**`, ...missed, "Asks by these ids will fail until they are updated."].join("\n");
  await fetch(process.env.TAKAR_ALERT_WEBHOOK, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content: text, text }), signal: AbortSignal.timeout(15_000) }).catch((e) => console.log("webhook failed:", e.message));
}
process.exit(bad ? 1 : 0);
