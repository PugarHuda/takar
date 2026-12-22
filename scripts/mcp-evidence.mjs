// Drive the official Telegraph MCP server (@telegraphprotocol/telegraph-protocol-mcp) over stdio and keep a
// transcript as hackathon evidence: every JSON-RPC request and response, with UTC timestamps.
//
//   node --env-file=.env scripts/mcp-evidence.mjs tools                       # list tools
//   node --env-file=.env scripts/mcp-evidence.mjs call <tool> '<json args>'   # one call
//
// Wallet mode (testnet wallet 0x39D2): TELEGRAPH_PRIVATE_KEY is taken from AGENT_PRIVATE_KEY for the child process only; it is
// never written to the transcript. Transcripts go to receipts/mcp/<UTC date>.jsonl (appended).
import { spawn } from "node:child_process";
import { appendFileSync, mkdirSync } from "node:fs";

const [cmd, tool, rawArgs] = process.argv.slice(2);
const day = new Date().toISOString().slice(0, 10);
mkdirSync("receipts/mcp", { recursive: true });
const KEY = process.env.TELEGRAPH_PRIVATE_KEY ?? process.env.AGENT_PRIVATE_KEY;
const SECRETS = [KEY, KEY?.replace(/^0x/, "")].filter((v) => v && v.length > 16);
// Transcripts are committed as evidence: redact, and refuse to write if a secret would still be in them.
const log = (dir, msg) => {
  let line = JSON.stringify({ at: new Date().toISOString(), dir, msg });
  for (const v of SECRETS) line = line.split(v).join("[redacted]");
  if (SECRETS.some((v) => line.toLowerCase().includes(v.toLowerCase()))) throw new Error("secret in transcript, not written");
  appendFileSync(`receipts/mcp/${day}.jsonl`, line + "\n");
};
const PINNED = "@telegraphprotocol/telegraph-protocol-mcp@2.4.4"; // bump deliberately after reading the release

// Only what npx needs plus the wallet key (a testnet-only wallet); the rest of .env stays out of the child.
const pass = ["PATH", "Path", "PATHEXT", "SystemRoot", "ComSpec", "TEMP", "TMP", "HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "TELEGRAPH_NODE"];
const child = spawn("npx", ["-y", PINNED], {
  shell: process.platform === "win32",
  env: { ...Object.fromEntries(pass.filter((k) => process.env[k]).map((k) => [k, process.env[k]])), TELEGRAPH_PRIVATE_KEY: KEY },
  stdio: ["pipe", "pipe", "inherit"],
});
let buf = "", next = 1;
const pending = new Map();
child.stdout.on("data", (d) => {
  buf += d;
  let i;
  while ((i = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
    if (!line) continue;
    const m = JSON.parse(line);
    log("recv", m);
    pending.get(m.id)?.(m); pending.delete(m.id);
  }
});
const rpc = (method, params) => new Promise((res) => {
  const m = { jsonrpc: "2.0", id: next++, method, params };
  pending.set(m.id, res); log("send", m); child.stdin.write(JSON.stringify(m) + "\n");
});
const notify = (method) => { const m = { jsonrpc: "2.0", method }; log("send", m); child.stdin.write(JSON.stringify(m) + "\n"); };

const init = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "takar-evidence", version: "0.1" } });
console.log("server:", JSON.stringify(init.result?.serverInfo));
notify("notifications/initialized");
if (cmd === "tools") {
  const r = await rpc("tools/list", {});
  for (const t of r.result?.tools ?? []) console.log(`${t.name}: ${(t.description ?? "").slice(0, 160).replace(/\s+/g, " ")}`);
} else if (cmd === "call") {
  const r = await rpc("tools/call", { name: tool, arguments: JSON.parse(rawArgs ?? "{}") });
  console.log(JSON.stringify(r.result ?? r.error, null, 1).slice(0, 6000));
}
child.kill();
process.exit(0);
