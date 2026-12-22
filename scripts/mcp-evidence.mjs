// Drive the official Telegraph MCP server (@telegraphprotocol/telegraph-protocol-mcp) over stdio and keep a
// transcript as hackathon evidence: every JSON-RPC request and response, with UTC timestamps.
//
//   node --env-file=.env scripts/mcp-evidence.mjs tools                       # list tools
//   node --env-file=.env scripts/mcp-evidence.mjs call <tool> '<json args>'   # one call
//
// Wallet mode: TELEGRAPH_PRIVATE_KEY is taken from AGENT_PRIVATE_KEY for the child process only; it is
// never written to the transcript. Transcripts go to receipts/mcp/<UTC date>.jsonl (appended).
import { spawn } from "node:child_process";
import { appendFileSync, mkdirSync } from "node:fs";

const [cmd, tool, rawArgs] = process.argv.slice(2);
const day = new Date().toISOString().slice(0, 10);
mkdirSync("receipts/mcp", { recursive: true });
const log = (dir, msg) => appendFileSync(`receipts/mcp/${day}.jsonl`, JSON.stringify({ at: new Date().toISOString(), dir, msg }) + "\n");

const child = spawn("npx", ["-y", "@telegraphprotocol/telegraph-protocol-mcp@latest"], {
  shell: process.platform === "win32",
  env: { ...process.env, TELEGRAPH_PRIVATE_KEY: process.env.TELEGRAPH_PRIVATE_KEY ?? process.env.AGENT_PRIVATE_KEY },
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
