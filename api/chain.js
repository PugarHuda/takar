// Takar chain miners, one function for all of them (Vercel function count).
//
//   POST /api/chain/<miner>   JSON body with the intent's params
//   GET  /api/chain/<miner>?param=...
//
// <miner>: gas | tx | balance | metric | validator | supply | depth (see lib/chainminers.mjs).
// vercel.json rewrites /api/chain/<miner> to /api/chain?q=<miner>.
// 400 = bad request, 422 = not establishable from the chain, 503 = upstream read failed: none is an answer.
import { MINERS } from "../lib/chainminers.mjs";

const hits = new Map();
const PER_MIN = Number(process.env.TAKAR_CHAIN_RATE_PER_MIN ?? 60);
function limited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > PER_MIN; // ponytail: per-instance window; shared store if abuse shows up
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Content-Type", "application/json");
  if (req.method === "OPTIONS") { res.setHeader("Access-Control-Allow-Headers", "content-type"); return res.status(204).end(); }
  const q = String(req.query?.q ?? "");
  const run = Object.hasOwn(MINERS, q) ? MINERS[q] : null;
  if (!run) return res.status(404).json({ error: `unknown miner "${q.slice(0, 20)}": one of ${Object.keys(MINERS).join(", ")}` });
  if (limited(String(req.headers["x-forwarded-for"] ?? "").split(",")[0] || "anon")) return res.status(429).json({ error: "rate limited" });
  let body = req.body ?? {};
  if (typeof body === "string") { try { body = JSON.parse(body || "{}"); } catch { return res.status(400).json({ error: "body must be JSON" }); } }
  const { q: _, ...query } = req.query ?? {};
  const params = { ...query, ...(req.method === "POST" ? body : {}) };
  if (JSON.stringify(params).length > 4000) return res.status(400).json({ error: "params too large" });
  const t0 = Date.now();
  try {
    const out = await run(params);
    res.setHeader("Cache-Control", "s-maxage=15");
    return res.status(200).json({ ...out, miner: `takar-${q}`, read_ms: Date.now() - t0 });
  } catch (e) {
    const status = e.status ?? 503;
    return res.status(status).json({ error: String(e.shortMessage ?? e.message).slice(0, 300) });
  }
}
