// Register the Takar chain miners (miner/chain/*.yaml) on the V2 Diamond, one registration each.
//
//   node --env-file=.env scripts/register-chain-miners.mjs --commit <sha> [--dry] [--only takar-gas,...]
//   node --env-file=.env scripts/register-chain-miners.mjs --commit <sha> --update [--dry]
//     --update: point the miners already in registrations.json at the YAMLs of <sha> with updateMiner()
//     (same registration id; the bond is unchanged while the intent count is). Used after the node rejects a YAML.
//
// Each YAML is served from raw.githubusercontent.com pinned to <sha>, so its bytes cannot change
// and the SHA-256 committed on chain stays true; the hosted bytes must equal `git show <sha>:path`.
// Bond: one per wallet across all its registrations ($1 first intent, $0.10 each after), in test
// USDC, returned on deregistration. Results are appended to miner/chain/registrations.json.
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { ethers } from "ethers";

const DIAMOND = "0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b";
const USDC = "0xcc194e1a843B658526D0D5C431f670028582Ae17";
const MIN_PRICE = 10_000n; // $0.01, the protocol floor
const OUT = "miner/chain/registrations.json";
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const commit = arg("--commit");
if (!/^[0-9a-f]{40}$/.test(commit ?? "")) throw new Error("--commit <full 40-char sha> is required");
const only = arg("--only")?.split(",");
const dry = process.argv.includes("--dry");
const update = process.argv.includes("--update");

const provider = new ethers.JsonRpcProvider(process.env.RPC ?? "https://ethereum-sepolia-rpc.publicnode.com", 11155111);
const wallet = new ethers.Wallet(process.env.AGENT_PRIVATE_KEY, provider);
const diamond = new ethers.Contract(DIAMOND, [
  "function registerMiner(string,bytes32,address,uint256,string[]) returns (uint256)",
  "function updateMiner(uint256,string,bytes32,address,uint256,string[]) returns (uint256)",
  "function isCanonicalIntent(string) view returns (bool)",
  "function minerBondOf(address) view returns (uint256,uint256,uint256)",
  "function quoteMinerBond(uint256) view returns (uint256,uint256)",
  "event MinerRegistered(uint256 indexed registrationId, address indexed miner, string yamlUrl, bytes32 yamlHash, address feeAddress, uint256 minPriceUsdc, string[] supportedIntents)",
], wallet);
const usdc = new ethers.Contract(USDC, ["function approve(address,uint256) returns (bool)", "function allowance(address,address) view returns (uint256)"], wallet);

const done = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : [];
const files = readdirSync("miner/chain").filter((f) => f.endsWith(".yaml")).filter((f) => !only || only.includes(f.replace(/\.yaml$/, "")));
console.log(`from ${wallet.address}  commit ${commit}  ${dry ? "(dry run)" : ""}`);

// The simulation reads the allowance on chain, so even a dry run needs it: approve, once, what the
// whole batch's bond is short of (one intent per file), plus a margin for rounding.
if (!update) {
  const [n, coveredUsd] = await diamond.minerBondOf(wallet.address);
  const [needUsd] = await diamond.quoteMinerBond(n + BigInt(files.length));
  const short = needUsd > coveredUsd ? needUsd - coveredUsd + 100_000n : 0n;
  if (short > 0n && (await usdc.allowance(wallet.address, DIAMOND)) < short) {
    const tx = await usdc.approve(DIAMOND, short);
    await tx.wait();
    console.log(`approve ${ethers.formatUnits(short, 6)} tUSDC for the bond  https://sepolia.etherscan.io/tx/${tx.hash}`);
  }
}

for (const f of files) {
  const slug = f.replace(/\.yaml$/, "");
  const prev = done.find((d) => d.slug === slug && d.registration_id);
  if (prev && !update) { console.log(`skip ${slug}: already registered as ${done.find((d) => d.slug === slug).registration_id}`); continue; }
  const path = `miner/chain/${f}`;
  const committed = execFileSync("git", ["show", `${commit}:${path}`]);
  const url = `https://raw.githubusercontent.com/PugarHuda/takar/${commit}/${path}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${slug}: YAML not reachable (${res.status}) ${url}`);
  const hosted = Buffer.from(await res.arrayBuffer());
  const hash = "0x" + createHash("sha256").update(hosted).digest("hex");
  if (hash !== "0x" + createHash("sha256").update(committed).digest("hex")) throw new Error(`${slug}: hosted bytes differ from ${commit}:${path}`);
  const intents = [...committed.toString("utf8").matchAll(/^ {4}intents: \[([A-Z0-9_, ]+)\]/gm)].flatMap((m) => m[1].split(",").map((s) => s.trim()));
  for (const i of intents) if (!(await diamond.isCanonicalIntent(i))) throw new Error(`${slug}: ${i} is not canonical`);

  if (update) {
    if (!prev) { console.log(`skip ${slug}: not registered yet (run without --update)`); continue; }
    if (prev.yaml_sha256 === hash) { console.log(`skip ${slug}: ${prev.registration_id} already on this YAML`); continue; }
    const uargs = [prev.registration_id, url, hash, wallet.address, MIN_PRICE, intents];
    await diamond.updateMiner.staticCall(...uargs).catch((e) => { throw new Error(`${slug}: update dry run reverted: ${e.shortMessage ?? e.message}`); });
    console.log(`${slug.padEnd(16)} update ${prev.registration_id} -> ${commit.slice(0, 7)}${dry ? " (simulated)" : ""}`);
    if (dry) continue;
    const tx = await diamond.updateMiner(...uargs);
    const rc = await tx.wait();
    if (rc.status !== 1) throw new Error(`${slug}: updateMiner reverted ${tx.hash}`);
    Object.assign(prev, { yaml_url: url, yaml_sha256: hash, updated: [...(prev.updated ?? []), { tx: tx.hash, at: new Date().toISOString() }] });
    writeFileSync(OUT, JSON.stringify(done, null, 2) + "\n");
    console.log(`  updated  https://sepolia.etherscan.io/tx/${tx.hash}`);
    continue;
  }
  const [n, coveredUsd] = await diamond.minerBondOf(wallet.address);
  const [needUsd] = await diamond.quoteMinerBond(n + BigInt(intents.length));
  const short = needUsd > coveredUsd ? needUsd - coveredUsd : 0n;
  const args = [url, hash, wallet.address, MIN_PRICE, intents];
  const id = await diamond.registerMiner.staticCall(...args).catch((e) => { throw new Error(`${slug}: dry run reverted: ${e.shortMessage ?? e.message}`); });
  console.log(`${slug.padEnd(16)} ${intents.join(",").padEnd(38)} bond +$${ethers.formatUnits(short, 6)}  id ${id}${dry ? " (simulated)" : ""}`);
  if (dry) continue;
  const tx = await diamond.registerMiner(...args);
  const rc = await tx.wait();
  if (rc.status !== 1) throw new Error(`${slug}: registerMiner reverted ${tx.hash}`);
  // The id is taken from this transaction's own event (the simulated id can move if someone registers in between),
  // and the event must name our wallet and the YAML hash we committed.
  const ev = rc.logs.filter((l) => l.address.toLowerCase() === DIAMOND.toLowerCase()).map((l) => { try { return diamond.interface.parseLog(l); } catch { return null; } }).find((e) => e?.name === "MinerRegistered");
  if (!ev || ev.args.miner.toLowerCase() !== wallet.address.toLowerCase() || ev.args.yamlHash !== hash) throw new Error(`${slug}: no matching MinerRegistered event in ${tx.hash}`);
  const realId = Number(ev.args.registrationId);
  if (realId !== Number(id)) console.log(`  note: simulated id ${id}, registered as ${realId}`);
  done.push({ slug, registration_id: realId, intents, yaml_url: url, yaml_sha256: hash, tx: tx.hash, at: new Date().toISOString() });
  writeFileSync(OUT, JSON.stringify(done, null, 2) + "\n");
  console.log(`  registered id ${realId}  https://sepolia.etherscan.io/tx/${tx.hash}`);
}
