// Buying a Gold Rush dossier: the asks, shared by scripts/dossier-run.mjs and api/dossier.js.
// `ask` and `ranked` are lib/telegraph.mjs's (or a signer-bound wrapper).
import { buildDossier, closures, closureFinding, cpiSeries, realRatio } from "./dossier.mjs";

// US CPI for the real-terms comparison: FRED CPIAUCNS (BLS), public, not a Telegraph answer.
const FRED = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=CPIAUCNS";
let cpi = null;
import { secondOpinion } from "./second.mjs";
import { readTenure, summariseTenure, readNearby, summariseNearby } from "./tenure.mjs";
import { troveSearch } from "./trove.mjs";
import { readNativeTitle, summariseNativeTitle } from "./nativetitle.mjs";
import { heritageFor } from "./heritage.mjs";
import { pramanCheck } from "./praman.mjs";
import { landCheck } from "./landcheck.mjs";
import { provenance } from "./provenance.mjs";
import { seriesText } from "./numeric.mjs";
import { goldRows } from "./dossier.mjs";

export const HISTORY = "6147", SURVEY = "6131"; // registration ids (the node retired the YAML ids 7310050 / 64176 on 2 Dec);
// "US$410" or "$20.67" (the pre-1934 official price is written without "US"). Not "A$".
export const usd = (txt) => Number(String(txt ?? "").match(/(?:US\$|(?<![A-Z])\$)\s?(\d[\d,]*(?:\.\d+)?)/)?.[1]?.replace(/,/g, "")) || null;

export async function gatherDossier(mine, { ask, ranked, run = new Date().toISOString(), unit = "goldrush", now = null, maxCompanies = 3, deep = true }) {
  const buy = async (params, minerId, why) => {
    const r = await ask({ intent: "RESEARCH_QUERY_GENERAL", params, minerId, unit, run, purpose: `goldrush:${why}` });
    return { r, receipt: { miner: r.ledger?.miner?.name ?? r.miner_name, id: String(r.ledger?.miner?.id ?? minerId), intent: "RESEARCH_QUERY_GENERAL", signal: r.signal_hash, cost: Number(r.ledger?.paidMicroUsdc ?? 10000) / 1e6, shape: r.result_shape } };
  };
  const ladder = await ranked("RESEARCH_QUERY_GENERAL").catch(() => []);
  const rankOf = (id) => { const i = ladder.findIndex((m) => String(m.id) === id); return i < 0 ? "not in the current ranking" : `#${i + 1} of ${ladder.length}`; };
  const registry = await fetch("https://devnode.telegraphprotocol.com/api/miners", { signal: AbortSignal.timeout(15_000) }).then((x) => x.json());
  const base = registry.find((m) => String(m.id) === HISTORY)?.base_url;
  if (!base) throw new Error("goldrush-qld-history is not in the node's registry");

  const question = `How much gold did ${mine} produce, when and why did it close, and who owned it?`.slice(0, 250);
  const [h, s, history] = await Promise.all([
    buy({ question }, HISTORY, `history ${mine}`),
    buy({ question: `Tell me about the ${mine} gold mine`.slice(0, 250) }, SURVEY, `survey ${mine}`),
    fetch(`${base}/ask?question=${encodeURIComponent(question)}`, { signal: AbortSignal.timeout(45_000) }).then((x) => x.json()),
  ]);
  if (!history?.site_no && !(history?.production ?? []).length) throw new Error(`goldrush-qld-history has no record for "${mine}"`);
  // Latest monthly price, unless the caller already has it (one source: no Telegraph intent quotes spot gold).
  if (!now) for (let back = 1; back <= 3 && !now; back++) {
    const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - back);
    const month = d.toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
    const p = await buy({ question: `What was the price of gold in ${month}?` }, HISTORY, `price ${month}`).catch(() => null); // a price the miner cannot give never sinks the dossier
    if (!p) continue;
    const v = usd(p.r.result?.answer);
    if (v) now = { month, ym: d.toISOString().slice(0, 7), usd: v, text: String(p.r.result.answer).split(". Prices:")[0].slice(0, 200), receipt: p.receipt };
  }
  const lastYear = Math.max(...(history.closure ?? []).map((c) => Number(c.year) || 0)) || null;
  let price = null;
  const p = lastYear ? await buy({ question: `What was the price of gold in ${lastYear}?` }, HISTORY, `price ${lastYear}`).catch(() => null) : null;
  if (p) {
    const then = usd(p.r.result?.answer);
    price = {
      year: lastYear,
      then: then ? `US$${then} per ounce (${String(p.r.result?.answer).split(/\. Prices:|\(source/)[0].slice(0, 180).trim()})` : "not found",
      now: now ? `US$${now.usd} per ounce in ${now.month} (${now.text}), single source` : "not found",
      ratio: then && now ? +(now.usd / then).toFixed(1) : null,
      real: then && now?.ym ? realRatio((cpi ??= cpiSeries(await seriesText("CPIAUCNS").catch(() => ""))), lastYear, then, now.ym, now.usd) : null,
      cpi_source: FRED,
      note: "Nominal dollars, not adjusted for inflation; the closure-year figure may be an official price rather than a market one (see its text).",
      receipt: p.receipt,
    };
  }
  // Who controls it today: each company in the ownership record, put to two company registers
  // (CORPORATE_REGISTRY_LOOKUP, different operators). Only `active` decides; nothing is assumed
  // about a company the registers cannot find.
  const ops = new Map(registry.map((m) => [String(m.id), m.fee_address ?? m.wallet_address ?? null]));
  const companies = [...new Set((history.ownership ?? [])
    .sort((a, b) => (b.period_from ?? 9999) - (a.period_from ?? 9999))
    .map((o) => String(o.owner ?? "").replace(/\s*\(.*?\)\s*/g, " ").trim())
    .filter((n) => /\b(limited|ltd|pty|corporation|company|inc|plc|nl)\b/i.test(n)))].slice(0, deep ? maxCompanies : 0); // deep: registry and research asks (offline script); the public API skips them
  const control = [];
  for (const company of companies) {
    const so = await secondOpinion({ intent: "CORPORATE_REGISTRY_LOOKUP_GENERAL", params: { company, jurisdiction: "Australia" } }, { ask: (a) => ask({ ...a, run, purpose: `goldrush:registry ${company}` }), ranked, operatorOf: (id) => ops.get(String(id)) ?? null, strictOperators: true, maxAsks: 4, unit, fields: ["active"] }).catch((e) => ({ verdict: "insufficient", why: e.message, answers: [] }));
    const used = (so.answers ?? []).filter((a) => a.usable);
    control.push({
      company, verdict: so.verdict,
      active: so.verdict === "agree" ? so.answer.active === true : null,
      legal_name: so.verdict === "agree" ? so.answer.legal_name ?? null : null,
      registration_id: so.verdict === "agree" ? so.answer.registration_id ?? null : null,
      other_differences: so.other_differences ?? [],
      why: so.why ?? (so.verdict === "disagree" ? `registers differ on ${so.differ.join(", ")}` : null),
      miners: used.map((a) => a.miner?.id), signals: used.map((a) => a.signal).filter(Boolean), cost: so.costUsd ?? 0,
    });
  }
  // Closures no record explains: two research miners from different operators (not the Gold Rush
  // miners) are asked why. What they say is reported as research, never as a record.
  const research = [];
  for (const c of closures(history.closure).filter((x) => deep && x.year && x.reason === "no source states a reason").slice(-2)) {
    const so = await secondOpinion({ intent: "RESEARCH_QUERY_GENERAL", params: { question: `Why did the ${mine} gold mine in Queensland stop operating in ${c.year}? Cite sources.`.slice(0, 250) } }, { ask: (a) => ask({ ...a, run, purpose: `goldrush:closure ${mine} ${c.year}` }), ranked, exclude: [HISTORY, SURVEY], operatorOf: (id) => ops.get(String(id)) ?? null, strictOperators: true, maxAsks: 4, unit, fields: [] }).catch((e) => ({ answers: [], why: e.message }));
    const answers = (so.answers ?? []).filter((a) => a.usable).map((a) => ({ miner: a.miner?.name ?? a.miner?.id, text: a.result?.answer ?? "", signal: a.signal }));
    // The record, where Trove has it: newspaper articles naming the mine around that year (needs TROVE_KEY).
    const newspapers = await troveSearch(mine, c.year).catch((e) => ({ error: String(e.message).slice(0, 120) }));
    research.push({ year: c.year, ...closureFinding(answers), cost: so.costUsd ?? 0, newspapers });
  }
  // Tenure today: the Queensland register around the survey's point, read directly (free, no ask).
  const g = history.gsq_record ?? {};
  const tenure = Number.isFinite(g.latitude) && Number.isFinite(g.longitude) ? await readTenure({ lat: g.latitude, lon: g.longitude }).then((f) => summariseTenure(f)).catch((e) => ({ error: String(e.message).slice(0, 160) })) : null;
  // Who is exploring within 20 km (same register, free): Ahmed's "other companies exploring nearby".
  const nearby = Number.isFinite(g.latitude) && Number.isFinite(g.longitude) ? await readNearby({ lat: g.latitude, lon: g.longitude }).then((f) => summariseNearby(f)).catch((e) => ({ error: String(e.message).slice(0, 160) })) : null;
  // Native title and Traditional Owners at the point (NNTT, Queensland), and heritage-listed places (free).
  const nativeTitle = Number.isFinite(g.latitude) && Number.isFinite(g.longitude) ? await readNativeTitle({ lat: g.latitude, lon: g.longitude }).then((f) => summariseNativeTitle(f)).catch((e) => ({ error: String(e.message).slice(0, 160) })) : null;
  const heritage = heritageFor(history.site_name ?? mine, g.locality);
  // The same registers read by another team's miner (NFT KING, 6147): IDs and fields compared.
  const land = tenure && !tenure.error && history.site_no ? await landCheck(base, history.site_no, { tenure, nativeTitle }).catch((e) => ({ error: String(e.message).slice(0, 120) })) : null;
  // Another team's arbitrator (Praman Desk), set against our records: a cross-check, not a record.
  const crossCheck = await pramanCheck(history.site_name ?? mine, goldRows(history.production ?? [])).catch((e) => ({ error: String(e.message).slice(0, 120) }));
  const receipts = [h.receipt, s.receipt, ...(price?.receipt ? [price.receipt] : []), ...(now?.receipt ? [now.receipt] : [])].map((r) => ({ ...r, rank: rankOf(r.id) }));
  const dossier = buildDossier({ mine, history, survey: s.r.result, paid: { history: h.r.result, survey: s.r.result }, price, control, research, tenure, exploring: nearby, nativeTitle, heritage, crossCheck, landCheck: land });
  const doc = {
      title: `Gold Rush dossier: ${mine}`,
      method: "Telegraph miners asked directly by id; structured rows from goldrush-qld-history's registered endpoint, tied to the paid answer; checks by Takar (lib/dossier.mjs). Figures are never merged or estimated.",
      generated_at: run,
      network: "Ethereum Sepolia testnet (test USDC)",
      dossier,
      receipts,
      paid_answers: { history: h.r.result, survey: s.r.result },
      structured_record: history, // goldrush-qld-history, direct call: lets anyone re-derive the dossier offline
    };
  // W3C PROV-JSON: where every figure came from, signed with the rest.
  doc.provenance = provenance(doc);
  return { now, doc };
}
