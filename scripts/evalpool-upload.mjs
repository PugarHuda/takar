// Sign and upload evaluation-pool rows (JSON Lines) to the Telegraph node.
//
//   node --env-file=.env scripts/evalpool-upload.mjs <file.jsonl> [--dry] [--limit N]
//
// Every row is also signed on its own (provenance.source_signer/source_signature over 0x + row hash), as the
// docs describe for "verified" provenance. Observed 22 Dec: the node still classes these rows "attested" (tried
// string/bytes signing, lowercase signer, v 0/1, another source_kind); the hash itself matches /mine. Rule:
// Keccak-256 of compact JSON {prompt, chosen, rejected[, truth]}, each text NFC-normalised, whitespace
// runs collapsed, ends trimmed, and escaped like Go's encoding/json (<, >, & as \u003c, \u003e, \u0026).
// Fields starting with "_" (local notes) are stripped before upload.
import { readFileSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { ethers } from "ethers";

const NODE = process.env.TELEGRAPH_NODE ?? "https://devnode.telegraphprotocol.com";
const norm = (s) => String(s ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
const goJson = (s) => JSON.stringify(s).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");

/** The node's row_hash for a row. */
export function rowHash(r) {
  const parts = [["prompt", r.prompt], ["chosen", r.chosen], ["rejected", r.rejected]];
  if (r.truth != null && norm(r.truth) !== "") parts.push(["truth", r.truth]);
  const compact = "{" + parts.map(([k, v]) => `${goJson(k)}:${goJson(norm(v))}`).join(",") + "}";
  return ethers.keccak256(ethers.toUtf8Bytes(compact));
}

export async function prepare(rows, wallet) {
  return Promise.all(rows.map(async (r) => {
    const clean = Object.fromEntries(Object.entries(r).filter(([k]) => !k.startsWith("_")));
    const hash = rowHash(clean);
    clean.provenance = { ...(clean.provenance ?? {}), source_signer: wallet.address, source_signature: await wallet.signMessage(hash) };
    return { row: clean, hash };
  }));
}

if (process.argv[1]?.endsWith("evalpool-upload.mjs")) {
  const file = process.argv[2];
  const lim = process.argv.indexOf("--limit");
  let rows = readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  if (lim > 0) rows = rows.slice(0, Number(process.argv[lim + 1]));
  const intents = [...new Set(rows.map((r) => r.intent_id))];
  if (intents.length !== 1 || !intents[0]) throw new Error(`one intent_id per upload, got ${intents.join(", ")}`);
  const INTENT = intents[0];
  const w = new ethers.Wallet(process.env.AGENT_PRIVATE_KEY);
  const prepared = await prepare(rows, w);
  const body = prepared.map((p) => JSON.stringify(p.row)).join("\n") + "\n";
  console.log(`${INTENT}: ${rows.length} rows from ${w.address}, ${body.length} bytes`);
  if (process.argv.includes("--dry")) { console.log(body.split("\n")[0].slice(0, 600)); process.exit(0); }
  const nonce = randomBytes(16).toString("hex");
  const msg = ["Telegraph eval-pool submission v1", `intent_id: ${INTENT}`, `body_sha256: ${createHash("sha256").update(body).digest("hex")}`, `nonce: ${nonce}`, "chain_id: 11155111"].join("\n");
  const r = await fetch(`${NODE}/api/evalpool/submissions?intent_id=${INTENT}&submitter=${w.address}`, {
    method: "POST", headers: { "content-type": "application/x-ndjson", "X-Evalpool-Signature": await w.signMessage(msg), "X-Evalpool-Nonce": nonce, "User-Agent": "takar/0.1 (+telegraph hackathon s2)" }, body });
  console.log(r.status, (await r.text()).slice(0, 1500));
}
