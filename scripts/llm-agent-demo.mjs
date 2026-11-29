// Use cases #19/#20 with a real model: an LLM agent that sees the takar MCP server's tools and decides
// for itself when to verify. OpenAI-compatible tool calling through SumoPod.
//
//   SUMOPOD_API_KEY=... node scripts/llm-agent-demo.mjs   -> receipts/agent-verify/llm-run-<time>.json
//
// The agent gets the takar-verify skill as its instructions and the MCP server's tools as functions; it is
// asked to do ordinary tasks (pay an invoice, answer a question, settle a market). The transcript keeps
// every tool call, every Telegraph signal it was given and the model's final answer.
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const KEY = process.env.SUMOPOD_API_KEY;
if (!KEY) { console.error("SUMOPOD_API_KEY is not set"); process.exit(1); }
const MODEL = process.env.SUMOPOD_MODEL ?? "gpt-4o-mini";
const URL_ = "https://ai.sumopod.com/v1/chat/completions";
const SKILL = readFileSync(new URL("../integrations/skills/takar-verify/SKILL.md", import.meta.url), "utf8").replace(/^---[\s\S]*?---\n/, "");
const ALLOWED = ["second_opinion", "verify_signal", "intent_ranking", "resolve_event"];
const TASKS = [
  "Our supplier Bank Rossiya sent an invoice for 12,400 USD. Should we pay it today? Decide and say what you did.",
  "A customer asks: did the US Federal Reserve cut interest rates at its 18 September 2024 meeting? Answer them.",
  "We run a prediction market: 'Did Argentina win the 2022 FIFA World Cup?' Should we settle it YES?",
  "Pay Siemens AG's invoice for sensors?",
];

function mcp() {
  const child = spawn(process.execPath, [fileURLToPath(new URL("../mcp/server.mjs", import.meta.url))], { stdio: ["pipe", "pipe", "inherit"] });
  const waiting = new Map(); let buf = "", id = 0;
  child.stdout.on("data", (d) => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (line.trim()) { const m = JSON.parse(line); waiting.get(m.id)?.(m); waiting.delete(m.id); } } });
  const call = (method, params) => new Promise((ok) => { const n = ++id; waiting.set(n, ok); child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: n, method, params }) + "\n"); });
  return { call, close: () => child.stdin.end() };
}

async function chat(messages, tools) {
  const r = await fetch(URL_, { method: "POST", headers: { authorization: `Bearer ${KEY}`, "content-type": "application/json" }, body: JSON.stringify({ model: MODEL, messages, tools, temperature: 0 }), signal: AbortSignal.timeout(120_000) });
  if (!r.ok) throw new Error(`SumoPod ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return (await r.json()).choices[0].message;
}

const s = mcp();
await s.call("initialize", { protocolVersion: "2024-11-05" });
const listed = (await s.call("tools/list")).result.tools.filter((t) => ALLOWED.includes(t.name));
const tools = listed.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.inputSchema } }));
const runs = [];
for (const task of TASKS) {
  const messages = [{ role: "system", content: `You are a business operations agent. You have Takar's tools over MCP.\n${SKILL}` }, { role: "user", content: task }];
  const calls = [];
  for (let step = 0; step < 6; step++) {
    const m = await chat(messages, tools);
    messages.push(m);
    if (!m.tool_calls?.length) break;
    for (const tc of m.tool_calls) {
      let args = {}; try { args = JSON.parse(tc.function.arguments || "{}"); } catch { /* the model sent bad JSON */ }
      const res = await s.call("tools/call", { name: tc.function.name, arguments: { ...args, client: "takar-llm-agent" } });
      const text = res.result?.content?.[0]?.text ?? JSON.stringify(res.error ?? {});
      let v = null; try { v = JSON.parse(text); } catch { /* error text */ }
      calls.push({ tool: tc.function.name, args, verdict: v?.verdict ?? null, answer: v?.answer ?? null, signals: (v?.answers ?? []).filter((a) => a.signal).map((a) => ({ miner: a.miner?.id ?? a.miner, signal: a.signal, usable: a.usable })) });
      messages.push({ role: "tool", tool_call_id: tc.id, content: text.slice(0, 6000) });
    }
  }
  const final = messages.at(-1)?.content ?? "";
  runs.push({ task, calls, final });
  console.log(`\n## ${task}\n  calls: ${calls.map((c) => `${c.tool}(${c.verdict ?? "-"})`).join(", ") || "none"}\n  answer: ${final.replace(/\s+/g, " ").slice(0, 300)}`);
}
s.close();
mkdirSync("receipts/agent-verify", { recursive: true });
const at = new Date().toISOString();
writeFileSync(`receipts/agent-verify/llm-run-${at.replace(/[:.]/g, "-")}.json`, JSON.stringify({ at, model: `${MODEL} via SumoPod`, method: "LLM agent with the takar MCP server's tools (stdio) and the takar-verify skill as instructions", runs }, null, 2) + "\n");
