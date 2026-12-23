// Season II Part 2 submissions through the signed API (no browser, no API key).
//
//   node --env-file=.env scripts/hackathon-submit.mjs submit <answers.json> [--dry]
//   node --env-file=.env scripts/hackathon-submit.mjs list
//
// answers.json: { "track": "MINER"|"WASM"|"EVAL", "item": "<registration id or row hash>", "account": "0x…",
//                 ...every answer field the API takes (contactName, contactEmail, discordUsername, projectName,
//                 githubUrl, accessUrl, howToRun, evidence, publicSummary, missions[], details{}, demoUrl, ...) }
// The signing wallet (AGENT_PRIVATE_KEY) must be the one that registered the item. A signed message is
// valid for 10 minutes and is never written anywhere by this script.
import { readFileSync } from "node:fs";
import { ethers } from "ethers";

const API = "https://backend.telegraphprotocol.com";
const w = new ethers.Wallet(process.env.AGENT_PRIVATE_KEY);
const signed = async (lines) => { const message = ["Telegraph Hackathon S2P2", ...lines, `Issued: ${new Date().toISOString()}`].join("\n"); return { message, signature: await w.signMessage(message) }; };
const post = async (path, body, method = "POST") => {
  const r = await fetch(API + path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const t = await r.text();
  return { status: r.status, body: t, short: t.slice(0, 2000) };
};

const [cmd, file] = process.argv.slice(2);
if (cmd === "list") {
  // One line per entry: console.log of the raw reply cuts long bodies at 10,000 characters.
  const r = await post("/hackathon/signed/submissions/list", await signed(["Action: list"]));
  let rows; try { rows = JSON.parse(r.body); } catch { rows = null; }
  if (!Array.isArray(rows)) console.log(r.status, r.short); else for (const e of rows) console.log(e.track, e.itemLabel ?? "", (e.itemKey ?? e.itemId ?? "").toString().slice(0, 12), e.status ?? "", e.projectName);
} else if (cmd === "submit") {
  const { track, item, account, ...answers } = JSON.parse(readFileSync(file, "utf8"));
  if (!["MINER", "WASM", "EVAL"].includes(track)) throw new Error("track must be MINER, WASM or EVAL");
  if (!ethers.isAddress(account)) throw new Error("account must be the Anjoman account's wallet address");
  if (!answers.details?.mcp) throw new Error("details.mcp (Telegraph MCP evidence) is required on every track");
  const size = JSON.stringify(answers.details).length;
  if (size > 20_000) throw new Error(`details is ${size} chars, limit 20000`);
  for (const [k, v] of Object.entries(answers.details)) if (typeof v !== "string" || !v.trim() || v.length > 4000) throw new Error(`details.${k} must be a non-empty string of at most 4000 chars`);
  console.log(`${track} ${item} -> account ${account}, signed by ${w.address}`);
  if (process.argv.includes("--dry")) { console.log(JSON.stringify({ track, item, ...answers }, null, 2).slice(0, 3000)); process.exit(0); }
  const sig = await signed(["Action: submit", `Track: ${track}`, `Item: ${item}`, `Account: ${account}`]);
  const path = track === "EVAL" ? "/hackathon/signed/eval-submissions" : "/hackathon/signed/submissions";
  { const r = await post(path, { ...sig, ...answers }); console.log(r.status, r.short); }
} else {
  console.log("usage: submit <answers.json> [--dry] | list");
}
