// Appends today's Telegraph health line to receipts/health.jsonl (once a day; run by the desk CI).
//   node scripts/health.mjs
import { readFileSync, appendFileSync, existsSync } from "node:fs";
import { healthIndex } from "../lib/network.mjs";
const SITE = process.env.TAKAR_SITE ?? "https://takar-telegraph.vercel.app";
const F = new URL("../receipts/health.jsonl", import.meta.url);
const today = new Date().toISOString().slice(0, 10);
if (existsSync(F) && readFileSync(F, "utf8").includes(`"day":"${today}"`)) { console.log("health: already recorded today"); process.exit(0); }
const get = (v) => fetch(`${SITE}/api/network?view=${v}`, { signal: AbortSignal.timeout(60_000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const [operators, disagreement] = await Promise.all([get("operators"), get("disagreement")]);
const audit = JSON.parse(readFileSync(new URL("../receipts/desks/with-without.json", import.meta.url), "utf8"));
if (!operators) { console.log("health: operators view unavailable, nothing recorded"); process.exit(0); }
const h = healthIndex({ operators, disagreement, audit });
appendFileSync(F, JSON.stringify(h) + "\n");
console.log("health:", JSON.stringify(h));
