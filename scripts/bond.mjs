// TakarBond on Ethereum Sepolia: operators stake test USDC behind a miner id; a paid answer the
// chain desks caught contradicting the chain becomes a claim that pays the buyer from that stake.
//   node --env-file=.env scripts/bond.mjs deploy                       verifiers: desk, Takar agent, Praman
//   node --env-file=.env scripts/bond.mjs stake --miner 6114 --amount 1 [--key RABBY_TEST_KEY]
//   node --env-file=.env scripts/bond.mjs status                       bonds, claims, what the desks would claim
//   node --env-file=.env scripts/bond.mjs sweep [--send]               file claims from receipts/desks (desk key)
//   node --env-file=.env scripts/bond.mjs execute --id N               anyone, once the contest window is over
//   node --env-file=.env scripts/bond.mjs deploy-v2                    TakarBond2: anyone may file a claim by posting 0.2 USDC
//   node --env-file=.env scripts/bond.mjs draw [--exclude 0xA,0xB]     the next deal's outside resolver seat, drawn from stakers
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync, appendFileSync } from "node:fs";
import { ethers } from "ethers";
import { USDC } from "../lib/telegraph.mjs";
import { contradicted, toClaim, evidenceText } from "../lib/bond.mjs";

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const cmd = process.argv[2] ?? "status";
const provider = new ethers.JsonRpcProvider(process.env.RPC ?? "https://ethereum-sepolia-rpc.publicnode.com", 11155111);
const wallet = (k) => { if (!process.env[k]) throw new Error(`no ${k} in .env`); return new ethers.Wallet(process.env[k], provider); };
const DIR = new URL("../receipts/bond/", import.meta.url);
const DEPLOY = new URL("deploy.json", DIR);
const artifact = JSON.parse(readFileSync(new URL("../onchain/TakarBond.artifact.json", import.meta.url), "utf8"));
const etherscan = (h) => `https://sepolia.etherscan.io/tx/${h}`;
const log = (row) => { mkdirSync(DIR, { recursive: true }); appendFileSync(new URL("log.jsonl", DIR), JSON.stringify({ at: new Date().toISOString(), ...row }) + "\n"); };
const deployed = () => existsSync(DEPLOY) ? JSON.parse(readFileSync(DEPLOY, "utf8")) : null;
const PRAMAN = "0x98021b20Efdb7ae2C57366010a6E0fDE207b4466";
const WINDOW = 3600, UNBOND = 2 * 86400; // testnet pacing: one hour to contest, two days to exit
const COVER = BigInt(Math.round(Number(arg("cover", process.env.TAKAR_BOND_COVER ?? "0.1")) * 1e6)); // per wrong answer
const erc20 = (w) => new ethers.Contract(USDC, ["function approve(address,uint256) returns (bool)", "function allowance(address,address) view returns (uint256)", "function balanceOf(address) view returns (uint256)"], w);
const STATUS = ["open", "contested", "paid", "dropped"];

function contract(w = provider) {
  const d = deployed();
  if (!d) throw new Error("TakarBond is not deployed yet (receipts/bond/deploy.json)");
  return new ethers.Contract(d.address, artifact.abi, w);
}

// Bonded miners come from Staked events since the deploy block (one operator per miner id).
async function bonds(c) {
  // Public RPCs prune old logs (eth_getLogs fails with "pruned history unavailable"), so the miner ids
  // come from our own stake log first, then from recent Staked events when the RPC still serves them.
  const ids = new Set();
  const logFile = new URL("log.jsonl", DIR);
  if (existsSync(logFile)) for (const l of readFileSync(logFile, "utf8").split("\n")) { try { const r = JSON.parse(l); if (r.action === "stake" && r.miner) ids.add(String(r.miner)); } catch {} }
  try { for (const e of await c.queryFilter(c.filters.Staked(), deployed().block)) ids.add(e.args.minerId.toString()); } catch {}
  const out = {};
  for (const id of ids) { const b = await c.bonds(id); out[id] = { operator: b.operator, amount: b.amount, reserved: b.reserved, unlockAt: Number(b.unlockAt) }; }
  return out;
}

function deskFindings() {
  const dir = new URL("../receipts/desks/", import.meta.url);
  return contradicted({ checks: readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(new URL(f, dir), "utf8"))) });
}

if (cmd === "deploy") {
  if (deployed()) throw new Error(`already deployed at ${deployed().address}`);
  const me = wallet("AGENT_PRIVATE_KEY");
  const verifiers = [wallet("TAKAR_DESK_KEY").address, me.address, PRAMAN];
  const c = await new ethers.ContractFactory(artifact.abi, artifact.bytecode, me).deploy(USDC, verifiers, WINDOW, UNBOND);
  const r = await c.deploymentTransaction().wait();
  mkdirSync(DIR, { recursive: true });
  writeFileSync(DEPLOY, JSON.stringify({ address: c.target, block: r.blockNumber, tx: r.hash, verifiers, window: WINDOW, unbondDelay: UNBOND, token: USDC }, null, 1));
  log({ action: "deploy", address: c.target, tx: r.hash, verifiers });
  console.log(`TakarBond at ${c.target}\n  verifiers ${verifiers.join(", ")}; contest window ${WINDOW / 3600} h, exit delay ${UNBOND / 86400} d\n  ${etherscan(r.hash)}`);
} else if (cmd === "deploy-v2") {
  const F = new URL("deploy-v2.json", DIR);
  if (existsSync(F)) throw new Error("TakarBond2 already deployed: receipts/bond/deploy-v2.json");
  const a2 = JSON.parse(readFileSync(new URL("../onchain/TakarBond2.artifact.json", import.meta.url), "utf8"));
  const me = wallet("AGENT_PRIVATE_KEY");
  const verifiers = [wallet("TAKAR_DESK_KEY").address, me.address, PRAMAN];
  const c = await new ethers.ContractFactory(a2.abi, a2.bytecode, me).deploy(USDC, verifiers, WINDOW, UNBOND, 200_000);
  const r = await c.deploymentTransaction().wait();
  writeFileSync(F, JSON.stringify({ address: c.target, block: r.blockNumber, tx: r.hash, verifiers, window: WINDOW, unbondDelay: UNBOND, claimBondUsdc: 0.2, token: USDC }, null, 1));
  log({ action: "deploy-v2", address: c.target, tx: r.hash, verifiers });
  console.log(`TakarBond2 at ${c.target}: anyone may file with a 0.2 USDC bond, a verifier must endorse
  ${etherscan(r.hash)}`);
} else if (cmd === "stake") {
  const miner = arg("miner"), amount = BigInt(Math.round(Number(arg("amount", "1")) * 1e6));
  if (!miner) throw new Error("--miner <registration id>");
  const w = wallet(arg("key", "RABBY_TEST_KEY")), c = contract(w), t = erc20(w);
  if ((await t.allowance(w.address, c.target)) < amount) await (await t.approve(c.target, ethers.MaxUint256)).wait();
  const r = await (await c.stake(miner, amount)).wait();
  log({ action: "stake", miner, operator: w.address, amount: amount.toString(), tx: r.hash });
  console.log(`miner ${miner}: ${w.address} staked ${Number(amount) / 1e6} USDC\n  ${etherscan(r.hash)}`);
} else if (cmd === "status") {
  const c = contract(), b = await bonds(c), n = Number(await c.claimCount());
  console.log(`TakarBond ${c.target}`);
  for (const [id, x] of Object.entries(b)) console.log(`  miner ${id}: ${Number(x.amount) / 1e6} USDC staked by ${x.operator}, ${Number(x.reserved) / 1e6} under claim${x.unlockAt ? `, exits ${new Date(x.unlockAt * 1000).toISOString()}` : ""}`);
  for (let i = 0; i < n; i++) { const k = await c.getClaim(i); console.log(`  claim ${i}: miner ${k.minerId} ${Number(k.amount) / 1e6} USDC ${STATUS[Number(k.status)]}, deadline ${new Date(Number(k.deadline) * 1000).toISOString()}: ${k.evidence}`); }
  const f = deskFindings(), by = {};
  for (const x of f) by[x.miner] = (by[x.miner] ?? 0) + 1;
  console.log(`  desk receipts: ${f.length} paid answers contradicted the chain (${Object.entries(by).map(([m, k]) => `${m}: ${k}`).join(", ")}); claimable now: ${f.filter((x) => b[x.miner]).length}`);
  const claims = [];
  for (let i = 0; i < n; i++) { const k = await c.getClaim(i); claims.push({ id: i, miner: k.minerId.toString(), amountUsdc: Number(k.amount) / 1e6, status: STATUS[Number(k.status)], deadline: new Date(Number(k.deadline) * 1000).toISOString(), signal: k.signal, evidence: k.evidence }); }
  writeFileSync(new URL("status.json", DIR), JSON.stringify({ at: new Date().toISOString(), ...deployed(),
    bonds: Object.entries(b).map(([miner, x]) => ({ miner, operator: x.operator, stakedUsdc: Number(x.amount) / 1e6, underClaimUsdc: Number(x.reserved) / 1e6, unlockAt: x.unlockAt || null })),
    claims, coverUsdc: Number(COVER) / 1e6,
    deskFindings: { contradicted: f.length, byMiner: by, claimable: f.filter((x) => b[x.miner]).length } }, null, 1));
} else if (cmd === "sweep") {
  const w = wallet("AGENT_PRIVATE_KEY"); // the desk wallet in CI: the buyer of these answers and a verifier
  const c = contract(w), b = await bonds(c), found = deskFindings();
  const claimed = new Set();
  for (const x of found) if (b[x.miner] && (await c.claimedSignal(x.signal))) claimed.add(x.signal.toLowerCase());
  const todo = toClaim(found, b, claimed, COVER);
  console.log(`${found.length} contradicted answers, ${Object.keys(b).length} bonded miners, ${todo.length} new claims`);
  for (const x of todo) {
    const ev = evidenceText(x);
    if (!process.argv.includes("--send")) { console.log(`  would claim ${Number(x.amount) / 1e6} USDC from miner ${x.miner}: ${ev}`); continue; }
    const r = await (await c.claim(x.miner, x.signal, x.amount, w.address, ev)).wait();
    log({ action: "claim", miner: x.miner, signal: x.signal, amount: x.amount.toString(), evidence: ev, tx: r.hash });
    console.log(`  claimed ${Number(x.amount) / 1e6} USDC from miner ${x.miner}: ${etherscan(r.hash)}`);
  }
} else if (cmd === "execute") {
  const id = arg("id"); if (id == null) throw new Error("--id N");
  const r = await (await contract(wallet(arg("key", "FINALIZER_KEY"))).execute(id)).wait();
  log({ action: "execute", id, tx: r.hash });
  console.log(`claim ${id} paid: ${etherscan(r.hash)}`);
} else if (cmd === "drill" || cmd === "drill-execute") {
  // ponytail: a labelled fire drill of TakarBond2's permissionless path. Miner 6114 has never answered
  // wrong, so the claim names a drill signal, not a real one; every wallet involved is Takar's own.
  const d2 = JSON.parse(readFileSync(new URL("deploy-v2.json", DIR), "utf8"));
  const a2 = JSON.parse(readFileSync(new URL("../onchain/TakarBond2.artifact.json", import.meta.url), "utf8"));
  const at = (w) => new ethers.Contract(d2.address, a2.abi, w);
  const step = async (action, w, call, extra = {}) => { const r = await (await call(at(w))).wait(); log({ action, contract: "TakarBond2", by: w.address, tx: r.hash, ...extra }); console.log(`${action}: ${etherscan(r.hash)}`); return r; };
  if (cmd === "drill") {
    const op = wallet("RABBY_TEST_KEY"), filer = wallet("FINALIZER_KEY"), verifier = wallet("TAKAR_DESK_KEY");
    const signal = ethers.id(arg("label", "takar-bond2-fire-drill-1"));
    for (const [w, amt] of [[op, 500_000n], [filer, 200_000n]]) if ((await erc20(w).allowance(w.address, d2.address)) < amt) await (await erc20(w).approve(d2.address, ethers.MaxUint256)).wait();
    const b = await at(op).bonds(6114);
    if (b.amount < 100_000n) await step("drill-stake", op, (c) => c.stake(6114, 500_000), { miner: "6114", amount: "500000" });
    const ev = "FIRE DRILL, not a wrong answer: miner 6114 has answered every probe right. This claim exercises TakarBond2's permissionless path end to end (non-verifier files with a 0.2 USDC bond, a verifier endorses, anyone executes after the 1 h window). All wallets are Takar's own.";
    const r = await step("drill-claim", filer, (c) => c.claim(6114, signal, 100_000, filer.address, ev), { miner: "6114", signal, amount: "100000", evidence: ev });
    const id = Number(await at(provider).claimCount()) - 1;
    await step("drill-approve", verifier, (c) => c.approve(id), { id });
    console.log(`claim ${id} filed in block ${r.blockNumber}; run "drill-execute --id ${id}" after the window`);
  } else if (cmd === "drill-execute") {
    const id = arg("id"); if (id == null) throw new Error("--id N");
    await step("drill-execute", wallet("FINALIZER_KEY"), (c) => c.execute(id), { id });
  }
} else if (cmd === "drill2" || cmd === "drill2-drop") {
  // The contested path: the operator contests, one verifier backs the claim, the outside seat (Praman) does
  // not, so the claim cannot pay and is dropped; the filer's bond goes to the operator. Takar cannot slash alone.
  const d2 = JSON.parse(readFileSync(new URL("deploy-v2.json", DIR), "utf8"));
  const a2 = JSON.parse(readFileSync(new URL("../onchain/TakarBond2.artifact.json", import.meta.url), "utf8"));
  const at = (w) => new ethers.Contract(d2.address, a2.abi, w);
  const step = async (action, w, call, extra = {}) => { const r = await (await call(at(w))).wait(); log({ action, contract: "TakarBond2", by: w.address, tx: r.hash, ...extra }); console.log(`${action}: ${etherscan(r.hash)}`); return r; };
  if (cmd === "drill2") {
    const op = wallet("RABBY_TEST_KEY"), filer = wallet("FINALIZER_KEY"), desk = wallet("TAKAR_DESK_KEY"), agent = wallet("AGENT_PRIVATE_KEY");
    const signal = ethers.id(arg("label", "takar-bond2-fire-drill-2-contested"));
    const ev = "FIRE DRILL 2, not a wrong answer: miner 6114 has answered every probe right. The operator contests; Takar's two verifier seats back the claim, Praman's seat does not, so it must be dropped and the filer's 0.2 USDC bond goes to the operator. All wallets but Praman's are Takar's own.";
    await step("drill2-claim", filer, (c) => c.claim(6114, signal, 100_000, filer.address, ev), { miner: "6114", signal, amount: "100000", evidence: ev });
    const id = Number(await at(provider).claimCount()) - 1;
    await step("drill2-contest", op, (c) => c.contest(id), { id });
    await step("drill2-approve", desk, (c) => c.approve(id), { id });
    await step("drill2-approve", agent, (c) => c.approve(id), { id });
    const refused = await at(filer).execute.staticCall(id).then(() => null, (e) => e.reason ?? e.shortMessage ?? String(e));
    log({ action: "drill2-execute-refused", contract: "TakarBond2", id, reason: refused });
    console.log(`execute with 2 of 3 verifiers: refused (${refused}); run "drill2-drop --id ${id}" after the window`);
  } else {
    const id = arg("id"); if (id == null) throw new Error("--id N");
    await step("drill2-drop", wallet("FINALIZER_KEY"), (c) => c.drop(id), { id });
  }
} else if (cmd === "draw") {
  // The next Trade Assurance deal's outside resolver seat, drawn from TakarBond stakers (lib/bond.mjs drawSeat).
  // Seed: the latest finalized Sepolia block hash. Takar's own wallets and --exclude addresses (the deal's parties) never sit.
  const { drawSeat } = await import("../lib/bond.mjs");
  const st = JSON.parse(readFileSync(new URL("status.json", DIR), "utf8"));
  const takar = ["AGENT_PRIVATE_KEY", "TAKAR_DESK_KEY", "RABBY_TEST_KEY", "FINALIZER_KEY"].filter((k) => process.env[k]).map((k) => new ethers.Wallet(process.env[k]).address);
  const exclude = [...takar, ...st.verifiers.slice(0, 2), ...String(arg("exclude", "")).split(",").filter(Boolean)];
  const block = await provider.getBlock("finalized");
  const seat = drawSeat(st.bonds, block.hash, exclude);
  const out = { at: new Date().toISOString(), seed: { chain: 11155111, block: block.number, hash: block.hash }, stakers: st.bonds.length, excluded: [...new Set(exclude)], seat, redo: "drawSeat(bonds from receipts/bond/status.json, seed.hash, excluded addresses) in lib/bond.mjs" };
  writeFileSync(new URL("panel-draw.json", DIR), JSON.stringify(out, null, 1) + "\n");
  console.log(seat ? `seat: miner ${seat.miner} (operator ${seat.operator}), ticket ${seat.ticket} of ${seat.totalMicro} micro-USDC across ${seat.pool} eligible staker(s), seed block ${block.number}` : "no eligible staker");
} else throw new Error(`unknown command ${cmd}`);
