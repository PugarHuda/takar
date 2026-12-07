// QA: one paid ask to each miner Trade Assurance asks by registration id (~$0.06 test USDC).
// node --env-file=.env scripts/qa-trade-miners.mjs [id,id]
// 3 Dec run: ChainSight 6204 (was 302) returned 404 for invoices and PREFLIGHT 6255 answered
// reconciled:false on matching amounts, so the invoice pair is TradeWire 4491 + Praman 6314.
import { ask } from "../lib/telegraph.mjs";

const INV = { invoice: "INV-2026-1107: 1000 units x USD 12.40 = USD 12,400.00", ledger: "GRN-5530 for PO-7781 and INV-2026-1107: 1000 units x USD 12.40 = USD 12,400.00, goods received 1000 units in good order" };
const CASES = [
  ["VESSEL_TELEMETRY_VERIFY_GENERAL", 6230, { vessel: "FINLANDIA" }],
  ["VESSEL_TELEMETRY_VERIFY_GENERAL", 5047, { vessel: "FINLANDIA" }],
  ["INVOICE_LEDGER_RECONCILE_GENERAL", 4491, INV],
  ["INVOICE_LEDGER_RECONCILE_GENERAL", 6314, INV],
  ["B2B_IDENTITY_ENRICHMENT_GENERAL", 5300, { company: "Siemens AG" }],
  ["SANCTIONS_SCREENING_MATCH_GENERAL", 5298, { name: "Bank Rossiya" }],
  ["SANCTIONS_SCREENING_MATCH_GENERAL", 6209, { name: "Bank Rossiya" }],
];
const only = process.argv[2] ? process.argv[2].split(",") : null;
let bad = 0;
for (const [intent, minerId, params] of CASES) {
  if (only && !only.includes(String(minerId))) continue;
  try {
    const r = await ask({ intent, params, minerId, unit: "qa", purpose: "qa: registration id" });
    console.log(`ok   ${minerId} ${intent}: ${r.miner_name ?? r.miner_id} ${JSON.stringify(r.result).slice(0, 140)}`);
  } catch (e) { bad++; console.log(`FAIL ${minerId} ${intent}: ${e.message.slice(0, 200)}`); }
}
process.exit(bad ? 1 : 0);
