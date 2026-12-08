// For every miner on Takar's open EAS record: the network scorer's latest score for that intent next to
// how its paid answers held up against the chain. Where the two disagree, one of them is missing something.
//   node scripts/score-vs-record.mjs   -> receipts/score-vs-record.json
import { writeFileSync } from "node:fs";

const SITE = "https://takar-telegraph.vercel.app";
const NODE = "https://devnode.telegraphprotocol.com";
const get = (u) => fetch(u, { signal: AbortSignal.timeout(60_000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

const rep = await get(`${SITE}/api/reputation`);
const registry = await get(`${NODE}/api/miners`);
if (!rep || !registry) throw new Error("reputation or registry unreadable");
const slugOf = new Map((Array.isArray(registry) ? registry : registry.miners ?? []).map((m) => [String(m.id), m.slug]));
const rows = [];
for (const intent of rep.intents) {
  const ranking = (await get(`${SITE}/api/reputation?intent=${encodeURIComponent(intent)}`))?.ranking ?? [];
  for (const r of ranking) {
    const slug = slugOf.get(String(r.minerId));
    if (!slug || r.answered === 0) continue;
    // Filtered by intent: a busy miner's unfiltered first page can hold only the last epoch or two.
    const scores = (await get(`https://anjoman.ai/api/explorer/scores?miner=${encodeURIComponent(slug)}&intent=${encodeURIComponent(intent)}&limit=20`))?.scores ?? [];
    const latest = scores.filter((s) => s.intent_id === intent).sort((a, b) => b.epoch_id - a.epoch_id)[0];
    const heldUp = r.right / r.answered;
    const scorer = latest ? Number(latest.score) : null;
    // Disagreement: the scorer ranks it well while its paid answers mostly failed against the chain, or the reverse.
    const verdict = scorer == null ? "not scored" : r.answered < 3 ? "too few answers" : scorer >= 0.5 && heldUp < 0.5 ? "scorer high, record low" : scorer < 0.1 && heldUp >= 0.8 ? "scorer low, record high" : "consistent";
    rows.push({ intent, minerId: String(r.minerId), slug, record: { right: r.right, wrong: r.wrong, unusable: r.unusable, answered: r.answered, heldUp: +heldUp.toFixed(3) }, scorer: latest ? { epoch: latest.epoch_id, score: scorer, rank: latest.rank } : null, verdict });
  }
}
// The explorer down reads as "not scored" everywhere: keep the last good file instead of overwriting it.
if (!rows.some((r) => r.scorer)) throw new Error("no scorer data read (explorer down?): receipts/score-vs-record.json left as it was");
const disagree = rows.filter((r) => /high|low/.test(r.verdict));
const doc = {
  run: new Date().toISOString(),
  how: "Record: Takar's open EAS verdicts (paid answers checked against the chain or a settled source). Scorer: the network's latest epoch score for the same miner and intent (anjoman explorer). 'Scorer high, record low' = scored >= 0.5 while under half its paid answers held up; 'scorer low, record high' = scored < 0.1 while at least 80% held up. Fewer than 3 paid answers: not judged.",
  summary: { pairs: rows.length, scored: rows.filter((r) => r.scorer).length, disagree: disagree.length },
  disagree, rows,
};
writeFileSync("receipts/score-vs-record.json", JSON.stringify(doc, null, 2) + "\n");
console.log(JSON.stringify(doc.summary), "\n" + disagree.map((r) => `${r.verdict}: ${r.minerId} ${r.slug} ${r.intent} scorer ${r.scorer.score} vs record ${r.record.right}/${r.record.answered}`).join("\n"));
