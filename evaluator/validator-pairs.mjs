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
const OUT = new URL("./data/validator-performance.jsonl", import.meta.url);
const INTENT = "VALIDATOR_PERFORMANCE_VERIFY_GENERAL";
const get = (p) => fetch(B + p).then((r) => r.json());

if (!process.argv.includes("--upload")) {
  const head = (await get("/eth/v1/beacon/headers/finalized")).data.header.message;
  const fin = Number(head.slot), root = head.state_root; // this node serves states by root, not by slot number
  const epoch = Math.floor(fin / 32);
  const vals = [];
  for (let s = 1; s <= 6000; s += 300) { // ponytail: GET in 300-id chunks, the node refuses one large POST
    const ids = Array.from({ length: 300 }, (_, i) => s + i).join(",");
    vals.push(...(await get(`/eth/v1/beacon/states/${root}/validators?id=${ids}&status=active_ongoing`)).data);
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
