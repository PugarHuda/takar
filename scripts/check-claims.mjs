// The figures JUDGE.md, README.md and apps/*/README.md state about the code, checked against the code.
// On 8 Dec six stale figures were found by hand (674 checks, 53, 33, 12 rounds, 73 signals, eleven tools).
//   npm test > test.log && node scripts/check-claims.mjs test.log
import { readFileSync } from "node:fs";

const log = readFileSync(process.argv[2] ?? "test.log", "utf8");
const sum = (re) => [...log.matchAll(re)].reduce((s, m) => s + Number(m[1]), 0);
const read = (f) => readFileSync(f, "utf8");
const judge = read("JUDGE.md"), readme = read("README.md"), trade = read("apps/trade-assurance/README.md"), gold = read("apps/gold-rush/README.md");
const cases = JSON.parse(read("receipts/trade-assurance/cases.json"));
const tools = [...read("mcp/server.mjs").matchAll(/^\s*name: "([a-z_]+)",$/gm)].length;
const words = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen"];

const total = sum(/^[^\n]*?: (\d+) checks? ok$/gm);
const tradeChecks = sum(/^trade[^\n]*?: (\d+) checks? ok$/gm);
const desksChecks = sum(/^desks[^\n]*?: (\d+) checks? ok$/gm);
const dossierChecks = sum(/^gold rush dossier rules: (\d+) checks? ok$/gm);
const rounds = cases.reduce((s, c) => s + c.rounds, 0);

const claims = [
  [`${total} offline checks`, judge, "JUDGE.md"],
  [`${total} checks plus`, judge, "JUDGE.md"],
  [`${total} offline checks`, readme, "README.md"],
  [`(${tradeChecks} checks + the replay)`, judge, "JUDGE.md"],
  [`${tradeChecks} checks + replay`, trade, "apps/trade-assurance/README.md"],
  [`(${desksChecks} offline checks)`, judge, "JUDGE.md"],
  [`${dossierChecks} offline checks`, gold, "apps/gold-rush/README.md"],
  [`all ${rounds} rounds re-decide`, judge, "JUDGE.md"],
  [`${words[tools]} tools`, judge, "JUDGE.md"],
];
let bad = 0;
for (const [text, doc, file] of claims) if (!doc.includes(text)) { bad++; console.log(`STALE ${file}: expected "${text}"`); }
console.log(`claims: ${claims.length - bad}/${claims.length} match the code (total ${total}, trade ${tradeChecks}, desks ${desksChecks}, dossier ${dossierChecks}, rounds ${rounds}, MCP tools ${tools})`);
process.exit(bad ? 1 : 0);
