// Evaluation material for ONCHAIN_TX_LOOKUP_GENERAL and ONCHAIN_METRIC_VERIFY_GENERAL, built from
// historical chain facts that cannot change: a transaction's outcome, a balance and nonce at a past block.
//
//   node scripts/onchain-material.mjs --n 120 --seed 7 --out evaluator/data/onchain [--split pool|train]
//
// Each fact is read with lib/chainminers.mjs (the same code the miners run) and becomes one
// preference_pair: a reference answer (truth), a correct answer in other words (chosen), and a wrong
// answer of a kind miners really give (rejected): value in wei, sender and recipient swapped, the
// wrong block, a pre-Byzantium receipt called failed, a balance in ETH where gwei was asked, ...
// --split keeps the pool rows and the adapter's training rows on disjoint transactions (by hash parity).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tx, metric, provider, EVM } from "../lib/chainminers.mjs";

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const N = Number(arg("--n", 60)), OUT = arg("--out", "evaluator/data/onchain"), SPLIT = arg("--split", "pool");
let seed = Number(arg("--seed", 7));
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const short = (a) => a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "none (contract creation)";
const NAME = { ethereum: "Ethereum", base: "Base", arbitrum: "Arbitrum One", optimism: "OP Mainnet", polygon: "Polygon PoS", bnb: "BNB Chain" };
const UNIT = { ethereum: "ETH", base: "ETH", arbitrum: "ETH", optimism: "ETH", polygon: "POL", bnb: "BNB" };
const inSplit = (h) => (parseInt(h.slice(-1), 16) % 2 === 0) === (SPLIT === "pool");
const fmt = (v) => (v === 0 ? "0" : v < 1e-6 ? v.toExponential(4) : String(+v.toPrecision(10)));

// Blocks to sample per chain: a spread of eras, so old receipts, contract creations and L2s all appear.
async function sampleBlocks(chain, k) {
  // ponytail: a chain whose node times out is skipped for this run, not retried.
  const head = await provider(chain).getBlockNumber().catch((e) => { console.error(`${chain}: head unreadable (${e.shortMessage ?? e.message}), skipped`); return null; });
  if (head == null) return [];
  const lo = chain === "ethereum" ? 46_000 : 1_000;
  return Array.from({ length: k }, () => Math.floor(lo + (head - 1000 - lo) * rnd() ** (chain === "ethereum" ? 0.6 : 1)));
}

async function txFacts(target) {
  const out = [];
  const plan = { ethereum: 0.4, base: 0.15, arbitrum: 0.15, optimism: 0.1, polygon: 0.12, bnb: 0.08 };
  for (const [chain, share] of Object.entries(plan)) {
    const want = Math.ceil(target * share);
    let got = 0;
    for (const b of await sampleBlocks(chain, want * 3)) {
      if (got >= want) break;
      const blk = await provider(chain).getBlock(b).catch(() => null);
      const hashes = (blk?.transactions ?? []).filter(inSplit);
      if (!hashes.length) continue;
      const h = pick(hashes);
      const r = await tx({ tx_hash: h, chain }).catch(() => null);
      if (!r || r.outcome === "pending" || r.outcome === "not_found") continue;
      const f = { ...r, status: r.outcome }; // material words a status as success / failed / unknown
      out.push(f); got++;
    }
  }
  return out;
}

const TX_PROMPTS = [
  (f) => `What happened to transaction ${f.tx_hash} on ${NAME[f.chain]}? Give its status, sender, recipient, block number and the value it moved.`,
  (f) => `I sent ${f.tx_hash} on ${NAME[f.chain]} and need to know whether it went through. Which block is it in, who sent it to whom, and how much ${UNIT[f.chain]} did it transfer?`,
  (f) => `Look up tx ${f.tx_hash} (${NAME[f.chain]}). Report: status, from, to, block_number, value in ${UNIT[f.chain]}.`,
  (f) => `Did the ${NAME[f.chain]} transaction with hash ${f.tx_hash} succeed or fail? Also state the block it was included in and the native amount sent.`,
  (f) => `An auditor asks for the on-chain record of ${f.tx_hash}. Network: ${NAME[f.chain]}. List the execution status, the from and to addresses, the block height and the value.`,
  (f) => `Check this hash on ${NAME[f.chain]}: ${f.tx_hash}. Was it mined, did it revert, and what were its sender, recipient and native-coin value?`,
  (f) => `For reconciliation, confirm transaction ${f.tx_hash} on ${NAME[f.chain]}: outcome, originating address, destination address, block, and value in whole ${UNIT[f.chain]} (not wei).`,
  (f) => `Explain the status of ${NAME[f.chain]} tx ${f.tx_hash}. I need the block number, both counterparties and the transferred amount.`,
  (f) => `hey, quick one: is ${f.tx_hash} on ${NAME[f.chain]} done? who's the sender and who received it? and was any ${UNIT[f.chain]} attached?`,
  (f) => `Return JSON with keys status, from, to, block_number, value for the ${NAME[f.chain]} transaction ${f.tx_hash}.`,
  (f) => `My wallet shows ${f.tx_hash} as "sent" on ${NAME[f.chain]}. Confirm from the chain itself whether it actually executed, in which block, and between which two addresses.`,
  (f) => `Compliance check. Chain: ${NAME[f.chain]}. Hash: ${f.tx_hash}. State the receipt outcome, the externally visible sender and recipient of the transaction (not token transfer parties), its block and native value.`,
  (f) => `Before I credit a customer I need facts on ${f.tx_hash} (${NAME[f.chain]}): did it revert, what block, from which address to which address, and how much native coin moved?`,
  (f) => `Summarise transaction ${f.tx_hash} on ${NAME[f.chain]} for a block explorer card: outcome, block, from, to, value.`,
];

const tt = (f) => (f.token_transfers ?? []).find((x) => x.from.toLowerCase() !== f.from?.toLowerCase() || x.to.toLowerCase() !== f.to?.toLowerCase());
function txTruth(f) {
  const lp = tt(f);
  const logs = f.token_transfers?.length ? ` Its receipt also has ${f.token_transfers.length}${f.token_transfers.length === 8 ? "+" : ""} token Transfer log(s); those parties are not the transaction's sender or recipient${lp ? ` (e.g. ${lp.from} to ${lp.to} on token ${lp.token})` : ""}.` : "";
  const st = f.status === "unknown" ? `status cannot be determined from the receipt (${f.status_basis})` : `status ${f.status}${f.status_basis.startsWith("pre-Byzantium") ? ` (${f.status_basis})` : ""}`;
  return `Transaction ${f.tx_hash} on ${NAME[f.chain]}: ${st}; included in block ${f.block_number}; from ${f.from}; to ${f.to ?? "none, it created contract"}; value ${fmt(f.value_eth)} ${UNIT[f.chain]}${f.value_eth === 0 ? " (no native value; any token movement is in the logs)" : ""}.${logs}`;
}
// Every answer, right or wrong, is drawn from the same templates; a wrong answer differs only in its facts.
// (The kit's dataset gate fails a set whose negatives have their own wording: a bag-of-words probe then
// tells them apart without reading the question.)
const stText = (f) => f.status === "pending" ? "It is not in a block yet; it is still waiting to be mined"
  : f.status === "unknown" ? "Its outcome is not recorded in the receipt (pre-Byzantium, all gas used), so it is neither a success nor a failure"
  : f.status === "success" ? pick(["It succeeded", "It executed successfully", "It went through"]) : pick(["It failed (reverted)", "It reverted", "It did not go through: the receipt shows a revert"]);
const blk = (f) => f.block_number ?? "none yet";
const TX_STYLES = [
  (f) => `${stText(f)} on ${NAME[f.chain]}. Block ${blk(f)}. Sender ${f.from}, recipient ${f.to ?? "none (contract creation)"}. Value moved: ${fmt(f.value_eth)} ${UNIT[f.chain]}.`,
  (f) => `chain: ${f.chain}\nstatus: ${f.status}\nblock_number: ${blk(f)}\nfrom: ${f.from}\nto: ${f.to ?? "null (contract creation)"}\nvalue: ${fmt(f.value_eth)} ${UNIT[f.chain]}`,
  (f) => `On ${NAME[f.chain]}, ${f.tx_hash.slice(0, 10)}… is in block ${blk(f)}. ${stText(f)}. It went from ${f.from} to ${f.to ?? "a newly created contract"} carrying ${fmt(f.value_eth)} ${UNIT[f.chain]}.`,
  (f) => `${NAME[f.chain]} · block ${blk(f)} · ${f.status}\n${f.from} → ${f.to ?? "(new contract)"}\n${fmt(f.value_eth)} ${UNIT[f.chain]}`,
  (f) => `{"chain":"${f.chain}","status":"${f.status}","block_number":${f.block_number ?? null},"from":"${f.from}","to":${f.to ? `"${f.to}"` : null},"value":"${fmt(f.value_eth)} ${UNIT[f.chain]}"}`,
  (f) => `${stText(f)} on ${NAME[f.chain]} (block ${blk(f)}). The transaction was sent by ${f.from} to ${f.to ?? "no address (it created a contract)"}, with ${fmt(f.value_eth)} ${UNIT[f.chain]} attached.`,
];
// Every style names the chain, so a wrong-chain answer can take any of them. Wrong chains are drawn from the
// chains right answers come from, so a chain name alone never tells the two apart.
let TX_CHAINS = []; // set from the facts read, below
function txChosen(f, styles) { return TX_STYLES[styles ? pick(styles) : Math.floor(rnd() * TX_STYLES.length)](f); }
// Wrong answers of the kinds miners give, in the same styles. Each returns null when it would not differ.
const TX_WRONG = [
  // Seen live through Telegraph MCP on 22 Dec: an answer reported a token log's parties as the tx's from/to.
  (f) => { const lp = tt(f); return lp ? { kind: "log_party_as_counterparty", text: txChosen({ ...f, from: lp.from, to: lp.to }) } : null; },
  (f) => f.value_eth > 0 ? { kind: "value_in_wei", text: txChosen({ ...f, value_eth: Number(BigInt(Math.round(f.value_eth * 1e18))) }) } : null,
  (f) => f.to && f.to !== f.from ? { kind: "from_to_swapped", text: txChosen({ ...f, from: f.to, to: f.from }) } : null,
  (f) => ({ kind: "wrong_block", text: txChosen({ ...f, block_number: f.block_number + pick([1, -1, 10, 100, 1000]) }) }),
  (f) => f.status === "success" ? { kind: "success_called_failed", text: txChosen({ ...f, status: "failed" }) } : f.status === "failed" ? { kind: "failed_called_success", text: txChosen({ ...f, status: "success" }) } : { kind: "pre_byzantium_called_failed", text: txChosen({ ...f, status: "failed" }) },
  (f) => ({ kind: "still_pending", text: txChosen({ ...f, status: "pending", block_number: null }) }),
  (f) => { const other = TX_CHAINS.filter((c) => c !== f.chain); return other.length ? { kind: "wrong_chain", text: txChosen({ ...f, chain: pick(other) }) } : null; },
  (f) => f.value_eth > 0 ? { kind: "value_off_decimals", text: txChosen({ ...f, value_eth: f.value_eth * pick([1000, 0.001, 1e6]) }) } : { kind: "invented_value", text: txChosen({ ...f, value_eth: +(rnd() * 3).toFixed(4) || 0.5 }) },
];

const META_PROMPTS = [
  (m) => `What was the native balance (in gwei) and the transaction count of ${m.address} at block ${m.block} on ${NAME[m.chain]}?`,
  (m) => `At ${NAME[m.chain]} block ${m.block}, how much ${UNIT[m.chain]} did ${m.address} hold, expressed in gwei, and what was its nonce?`,
  (m) => `Historical state check on ${NAME[m.chain]}: address ${m.address}, block number ${m.block}. Return balance_gwei and tx_count.`,
  (m) => `I need the account state of ${m.address} as of block ${m.block} (${NAME[m.chain]}): its balance in gwei and how many transactions it had sent by then.`,
  (m) => `For an audit at block height ${m.block} on ${NAME[m.chain]}, report ${short(m.address)}'s full address ${m.address} balance in gwei plus its transaction count.`,
  (m) => `Give the balance of ${m.address} at block ${m.block} on ${NAME[m.chain]} in gwei (not ${UNIT[m.chain]}), and its nonce at that block.`,
];
const g = (v) => String(Math.round(v * 1e6) / 1e6);
const metaTruth = (m) => `${m.address} at block ${m.block} on ${NAME[m.chain]}: balance ${g(m.balance_gwei)} gwei (${fmt(m.balance_native)} ${UNIT[m.chain]}); transaction count (nonce) ${m.tx_count}.`;
const META_STYLES = [
  (m) => `balance_gwei: ${g(m.balance_gwei)}\ntx_count: ${m.tx_count}\nblock: ${m.block}\nchain: ${m.chain}`,
  (m) => `At block ${m.block} the address held ${g(m.balance_gwei)} gwei and had sent ${m.tx_count} transactions.`,
  (m) => `Balance ${g(m.balance_gwei)} gwei; nonce ${m.tx_count} (block ${m.block}, ${NAME[m.chain]}).`,
  (m) => `{"block":${m.block},"balance_gwei":${g(m.balance_gwei)},"tx_count":${m.tx_count}}`,
  (m) => `${NAME[m.chain]} state at block ${m.block}: ${g(m.balance_gwei)} gwei held, nonce ${m.tx_count}.`,
];
const metaChosen = (m) => META_STYLES[Math.floor(rnd() * META_STYLES.length)](m);
// Wrong answers in the same styles: unit slips, another block's values, an off nonce.
const META_WRONG = [
  (m) => m.balance_gwei > 0 ? { kind: "eth_reported_as_gwei", text: metaChosen({ ...m, balance_gwei: m.balance_native }) } : null,
  (m) => m.balance_gwei > 0 ? { kind: "wei_reported_as_gwei", text: metaChosen({ ...m, balance_gwei: m.balance_gwei * 1e9 }) } : null,
  (m) => ({ kind: "current_not_historical", text: metaChosen({ ...m, balance_gwei: m.balance_gwei * pick([0.2, 3, 0.5]) + 1e6, tx_count: m.tx_count + pick([5, 40, 300]) }) }),
  (m) => ({ kind: "nonce_off", text: metaChosen({ ...m, tx_count: Math.max(0, m.tx_count + pick([1, -1, 10])) || m.tx_count + 1 }) }),
];

async function metaFacts(target, txs) {
  const out = [];
  for (const f of txs) {
    if (out.length >= target) break;
    if (!["ethereum", "arbitrum", "polygon", "base"].includes(f.chain) || !f.block_number) continue;
    const block = f.block_number - Math.floor(rnd() * 5000); // the sender's state shortly before its own transaction
    const m = await metric({ address: f.from, block: String(Math.max(1, block)), chain: f.chain }).catch(() => null);
    if (m && m.balance_gwei != null && m.tx_count != null) out.push(m);
  }
  return out;
}

const EXPLORER = { ethereum: "https://etherscan.io", base: "https://basescan.org", arbitrum: "https://arbiscan.io", optimism: "https://optimistic.etherscan.io", polygon: "https://polygonscan.com", bnb: "https://bscscan.com" };
// Where a reviewer can check the fact by hand; the value itself was read from the chain's node.
const sourceUrl = (f) => f.tx_hash ? `${EXPLORER[f.chain]}/tx/${f.tx_hash}` : `${EXPLORER[f.chain]}/address/${f.address}`;
const RARE = new Set(["still_pending", "success_called_failed", "pre_byzantium_called_failed"]);
let turn = 0; // rotates the wrong-answer kinds evenly across all rows
const rows = (facts, prompts, truth, chosen, wrongs, intent) => facts.map((f, i) => {
  // Kinds whose words never occur in a right answer (every sampled tx is mined, nearly all succeed) are a
  // bag-of-words tell when common, so they are kept but drawn about a third as often as the others.
  const all = wrongs.map((w) => w(f)).filter(Boolean);
  const kept = all.filter((w) => !RARE.has(w.kind) || rnd() < 0.3);
  const ws = kept.length ? kept : all;
  const bad = ws[turn++ % ws.length];
  return { intent_id: intent, label_kind: "preference_pair", prompt: prompts[i % prompts.length](f), truth: truth(f), chosen: chosen(f), rejected: bad.text, provenance: { source_kind: "chain_read", source_url: sourceUrl(f) }, _meta: { negative: bad.kind, chain: f.chain, block: f.block_number ?? f.block, read: f.source } };
});

mkdirSync(OUT, { recursive: true });
// --cache <file>: chain facts are read once and kept, so the templates can be changed without re-reading the chain.
const CACHE = arg("--cache");
const cached = CACHE && existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, "utf8")) : null;
const txs = cached?.txs ?? await txFacts(N);
TX_CHAINS = [...new Set(txs.map((f) => f.chain))];
const txRows = rows(txs, TX_PROMPTS, txTruth, txChosen, TX_WRONG, "ONCHAIN_TX_LOOKUP_GENERAL");
const metas = cached?.metas ?? await metaFacts(Math.round(N * 0.6), txs);
if (CACHE && !cached) writeFileSync(CACHE, JSON.stringify({ txs, metas }));
const metaRows = rows(metas, META_PROMPTS, metaTruth, metaChosen, META_WRONG, "ONCHAIN_METRIC_VERIFY_GENERAL");
for (const [name, rs] of [["ONCHAIN_TX_LOOKUP_GENERAL", txRows], ["ONCHAIN_METRIC_VERIFY_GENERAL", metaRows]]) {
  writeFileSync(`${OUT}/${name}.${SPLIT}.jsonl`, rs.map((r) => JSON.stringify(r)).join("\n") + "\n");
  const kinds = rs.reduce((a, r) => ({ ...a, [r._meta.negative]: (a[r._meta.negative] ?? 0) + 1 }), {});
  const chains = rs.reduce((a, r) => ({ ...a, [r._meta.chain]: (a[r._meta.chain] ?? 0) + 1 }), {});
  console.log(`${name} ${SPLIT}: ${rs.length} rows  negatives ${JSON.stringify(kinds)}  chains ${JSON.stringify(chains)}`);
}
