// Evaluation material for VALIDATOR_PERFORMANCE_VERIFY_GENERAL from the beacon chain itself (one finalized
// state, its epoch named in every prompt). Built after Takar's chain desk caught miner 6204 answering 32 ETH
// for a 314 ETH consolidated validator (telegraphprotocol/bounties#252) and 6121 answering in ETH instead of gwei.
//
//   node evaluator/validator-pairs.mjs            -> evaluator/data/validator-performance.jsonl
//   node --env-file=.env evaluator/validator-pairs.mjs --upload    signs and POSTs the rows to the node's eval pool
//
// Better answer: the effective balance in gwei, as the beacon state holds it. Worse answer: one error a judge
// can see from the question and answer alone: the pre-Pectra 32 ETH default for a consolidated validator,
// the right figure in ETH where gwei is asked, a balance above the protocol maximum, or a missing figure.
import { writeFileSync, readFileSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { ethers } from "ethers";

const B = "https://ethereum-beacon-api.publicnode.com";
// --set 2: consolidated validators from further up the registry, each prompt built from that validator's own
// record (withdrawal address, activation epoch, balance), since templated prompts were refused as near-duplicates.
const SET2 = process.argv.includes("--set") && process.argv[process.argv.indexOf("--set") + 1] === "2";
const OUT = new URL(SET2 ? "./data/validator-performance-2.jsonl" : "./data/validator-performance.jsonl", import.meta.url);
const INTENT = "VALIDATOR_PERFORMANCE_VERIFY_GENERAL";
const get = (p) => fetch(B + p).then((r) => r.json());

if (!process.argv.includes("--upload")) {
  const head = (await get("/eth/v1/beacon/headers/finalized")).data.header.message;
  const fin = Number(head.slot), root = head.state_root; // this node serves states by root, not by slot number
  const epoch = Math.floor(fin / 32);
  const vals = [];
  for (let s = SET2 ? 6001 : 1; s <= (SET2 ? 60000 : 6000); s += SET2 ? 900 : 300) { // ponytail: GET in 300-id chunks, the node refuses one large POST
    const ids = Array.from({ length: 300 }, (_, i) => s + i).join(",");
    const page = async () => (await get(`/eth/v1/beacon/states/${root}/validators?id=${ids}&status=active_ongoing`).catch(() => ({}))).data;
    vals.push(...((await page()) ?? (await new Promise((r) => setTimeout(r, 2000)), await page()) ?? []));
  }
  if (SET2) {
    const ctx = [
      (v, e) => `A staking dashboard lists validator ${v.index} (withdrawal address 0x${v.validator.withdrawal_credentials.slice(26)}) and claims it still holds the 32 ETH it was activated with. Using the beacon state at epoch ${e}, what is its effective balance in gwei?`,
      (v, e) => `Validator ${v.index} has been active since epoch ${v.validator.activation_epoch}. A payout model needs its effective balance as of epoch ${e}, expressed in gwei (not ETH). What is it?`,
      (v, e) => `Before auto-compounding rewards for the operator at 0x${v.validator.withdrawal_credentials.slice(26, 34)}…, confirm the effective balance of validator ${v.index} at epoch ${e}. Answer as {"effective_balance": <gwei>}.`,
      (v, e) => `Is Ethereum validator ${v.index} a consolidated (0x02, above 32 ETH) validator at epoch ${e}? Give its effective balance in gwei so the answer can be checked.`,
      (v, e) => `An incident report about validator ${v.index} prices missed rewards by its stake. What stake should it use: the effective balance at epoch ${e}, in gwei?`,
    ];
    const big2 = vals.filter((v) => +v.validator.effective_balance > 32e9).slice(0, 80);
    const rows = big2.map((v, k) => {
      const eb = Number(v.validator.effective_balance);
      const right = { effective_balance: eb, validator_index: Number(v.index), epoch, consolidated: true, source: `beacon state ${root} (slot ${fin})` };
      const wrong = [{ ...right, effective_balance: 32e9, consolidated: false, note: "standard 32 ETH validator" }, { ...right, effective_balance: eb / 1e9 }, { ...right, effective_balance: Math.round(eb * 1.5 / 1e9) * 1e9 }][k % 3]; // pre-Pectra default | ETH where gwei is asked | a balance the state does not show
      return { prompt: ctx[k % ctx.length](v, epoch), chosen: JSON.stringify(right), rejected: JSON.stringify(wrong), label_kind: "preference_pair", provenance: { source_kind: "public_data", source_url: `${B}/eth/v1/beacon/states/${root}/validators/${v.index}` } };
    });
    writeFileSync(OUT, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
    console.log(`set 2: ${rows.length} pairs, consolidated validators in indices 6001-60000, epoch ${epoch}`);
    process.exit(0);
  }
  const big = vals.filter((v) => +v.validator.effective_balance > 32e9);
  const std = vals.filter((v) => +v.validator.effective_balance === 32e9).filter((_, i) => i % 12 === 0).slice(0, 40);
  const J = (o) => JSON.stringify(o);
  const ASK = [
    (i, e) => `What is the effective balance, in gwei, of Ethereum beacon-chain validator index ${i} at epoch ${e}?`,
    (i, e) => `Beacon chain validator ${i}, epoch ${e}: effective balance in gwei?`,
    (i, e) => `Report validator ${i}'s effective balance (gwei) on Ethereum mainnet as of epoch ${e}.`,
  ];
  const rows = [];
  [...big, ...std].forEach((v, k) => {
    const eb = Number(v.validator.effective_balance), consolidated = eb > 32e9;
    const right = { effective_balance: eb, validator_index: Number(v.index), epoch, source: `beacon state at slot ${fin}` };
    const wrong = consolidated
      ? [{ ...right, effective_balance: 32e9 }, { ...right, effective_balance: eb / 1e9 }][k % 2] // pre-Pectra default | ETH where gwei is asked
      : [{ ...right, effective_balance: 32 }, { ...right, effective_balance: 2100e9 }, { ...right, effective_balance: null }][k % 3]; // ETH units | above the 2048 ETH max | missing
    rows.push({ prompt: ASK[k % ASK.length](v.index, epoch), chosen: J(right), rejected: J(wrong), label_kind: "preference_pair",
      provenance: { source_kind: "public_data", source_url: `${B}/eth/v1/beacon/states/${root}/validators/${v.index}` } });
  });
  writeFileSync(OUT, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
  console.log(`${rows.length} pairs (${big.length} consolidated, ${rows.length - big.length} at 32 ETH), epoch ${epoch}, slot ${fin}`);
} else {
  // Signed upload, per anjoman.ai/docs/scoring/contribute-evaluation-data: EIP-191 over five lines.
  const body = readFileSync(OUT);
  const w = new ethers.Wallet(process.env.AGENT_PRIVATE_KEY);
  const nonce = randomBytes(16).toString("hex");
  const msg = ["Telegraph eval-pool submission v1", `intent_id: ${INTENT}`, `body_sha256: ${createHash("sha256").update(body).digest("hex")}`, `nonce: ${nonce}`, "chain_id: 11155111"].join("\n");
  const sig = await w.signMessage(msg);
  const r = await fetch(`https://devnode.telegraphprotocol.com/api/evalpool/submissions?intent_id=${INTENT}&submitter=${w.address}`, {
    method: "POST", headers: { "content-type": "application/x-ndjson", "X-Evalpool-Signature": sig, "X-Evalpool-Nonce": nonce, "User-Agent": "takar/0.1 (+telegraph hackathon s2)" }, body });
  console.log(r.status, (await r.text()).slice(0, 800));
}
