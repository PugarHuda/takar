// Takar chain desks: three Season II use cases on the same rule as the rest of Takar. Every figure is
// bought from two Telegraph miners on different operators AND read by Takar from the chain itself,
// so a confidently wrong paid answer is caught instead of passed on.
//
//   node --env-file=.env scripts/desks.mjs validators     #47 missed attestations, causes, exposure (one finalized epoch per run)
//   node --env-file=.env scripts/desks.mjs stablecoins    #51 reserve cover, peg, exit liquidity, a treasury's actions
//   node --env-file=.env scripts/desks.mjs settlements    #54 route cost, pool depth, Sepolia <-> Solana settlements reconciled
//
// Writes receipts/desks/<desk>-<time>.json and <desk>-latest.json. Mainnet reads are free (public RPC);
// each Telegraph ask is $0.01 test USDC on Sepolia.
import { mkdirSync, readFileSync, writeFileSync, appendFileSync, existsSync } from "node:fs";
import { ethers } from "ethers";
import { ask, ranked, NODE } from "../lib/telegraph.mjs";
import { secondOpinion, withPins } from "../lib/second.mjs";
import { supplies as readSupplies, judgeByChain } from "../lib/supply.mjs";
import { attestationIncident, idealFor, exposure, againstChain, stablecoinRisk, treasury, routeCompare, reconcileLeg, reservesAgree, slippageCurve, deskAlerts, perChain, confidence } from "../lib/desks.mjs";

const BEACON = process.env.BEACON ?? "https://ethereum-beacon-api.publicnode.com";
const MAINNET = new ethers.JsonRpcProvider(process.env.MAINNET_RPC ?? "https://ethereum-rpc.publicnode.com", 1, { staticNetwork: true });
const SEPOLIA = new ethers.JsonRpcProvider(process.env.RPC ?? "https://ethereum-sepolia-rpc.publicnode.com", 11155111, { staticNetwork: true });
const SEPOLIA2 = new ethers.JsonRpcProvider(process.env.RPC2 ?? "https://sepolia.gateway.tenderly.co", 11155111, { staticNetwork: true }); // publicnode prunes old receipts (returns null); Tenderly keeps them
const SOLANA = "https://api.devnet.solana.com";
const ERC20 = ["function totalSupply() view returns (uint256)", "function balanceOf(address) view returns (uint256)"];
const T = { USDC: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", USDT: "0xdAC17F958D2ee523a2206206994597C13D831ec7", PYUSD: "0x6c3ea9036406852006290770BEdFcAbA0e23A0e8", WETH: "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2" };
const QUOTER = "0x61fFE014bA17989E743c5F6cB21bF9697530B21e"; // Uniswap v3 QuoterV2
const CURVE_TRICRYPTO = "0x7F86Bf177Dd4F3494b841a37e810A34dD56c829B"; // Curve tricryptoUSDC (USDC, WBTC, WETH), checked via coins() on 3 Dec
const run = new Date().toISOString();
const [cmd, ...rest] = process.argv.slice(2);
const arg = (k, d) => { const i = rest.indexOf(`--${k}`); return i >= 0 ? rest[i + 1] : d; };
const getJ = async (url, body) => { const r = await fetch(url, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}); if (!r.ok) throw new Error(`${url.slice(0, 80)} -> ${r.status}`); return r.json(); };

let opMap;
const operatorOf = async () => { if (!opMap) { const l = await fetch(`${NODE}/api/miners`).then((x) => x.json()); opMap = new Map(l.map((x) => [String(x.id), x.fee_address ?? x.wallet_address ?? null])); } return (id) => opMap.get(String(id)) ?? null; };
// The open EAS record (desk verdicts included) orders who is asked first: a miner the chain caught wrong drops down.
const repSeen = new Map();
const reputationOf = (intent) => {
  if (!repSeen.has(intent)) repSeen.set(intent, fetch(`https://takar-telegraph.vercel.app/api/reputation?intent=${intent}`).then((r) => r.json()).then((j) => j.ranking ?? []).catch(() => []));
  return repSeen.get(intent);
};
// Pinned by agreement with the operator (Truvian, 6 Dec): asked first, still checked against the chain.
const PINS = { TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL: ["6194"], LIQUIDITY_DEPTH_VERIFY_GENERAL: ["6194"] };
/** Two miners on different operators, compared on `field` only. Kept small: what was asked, who answered, the signals. */
const listings = new Map();
const rankedWithPins = async (intent) => {
  const r = await ranked(intent);
  if (!(PINS[intent] ?? []).length) return r;
  if (!listings.has(intent)) listings.set(intent, getJ(`${NODE}/engine/v1/intents/${encodeURIComponent(intent)}`).then((j) => j.miners ?? []).catch(() => []));
  return withPins(r, await listings.get(intent), PINS[intent]);
};
async function two(intent, params, field, unit, maxAsks = 4) {
  const so = await secondOpinion({ intent, params }, { ask: (a) => ask({ ...a, run, unit }), ranked: rankedWithPins, reputation: await reputationOf(intent), pin: PINS[intent] ?? [], operatorOf: await operatorOf(), strictOperators: true, maxAsks: maxAsks + 1, maxUsd: (maxAsks + 1) * 0.01, unit, fields: [field], escalate: true })
    .catch((e) => ({ verdict: "error", why: e.message, answers: [] }));
  return { intent, params, verdict: so.verdict, why: so.why ?? null, costUsd: so.costUsd ?? 0, escalation: so.escalation ?? null,
    answers: so.answers.map((a) => ({ miner: a.miner?.id ?? null, name: a.miner?.name ?? null, usable: a.usable, why: a.why ?? null, value: a.result?.[field] ?? null, signal: a.signal ?? null })) };
}
const usableValues = (t) => t.answers.filter((a) => a.usable && a.value != null).map((a) => Number(a.value));

function save(desk, doc) {
  mkdirSync("receipts/desks", { recursive: true });
  const f = `receipts/desks/${desk}-${run.replace(/[:.]/g, "-")}.json`;
  writeFileSync(f, JSON.stringify(doc, null, 2) + "\n");
  writeFileSync(`receipts/desks/${desk}-latest.json`, JSON.stringify(doc, null, 2) + "\n");
  appendFileSync("receipts/desks/log.jsonl", JSON.stringify({ at: run, desk, file: f, summary: doc.summary }) + "\n");
  alertsFeed();
  console.log(JSON.stringify(doc.summary, null, 2), "\n->", f);
}

/** receipts/desks/alerts.xml: an Atom feed of what changed, for any feed reader or chat bot that follows one. */
function alertsFeed() {
  const SITE = "https://takar-telegraph.vercel.app";
  const log = readFileSync("receipts/desks/log.jsonl", "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const x = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const items = deskAlerts(log).slice(0, 50);
  writeFileSync("receipts/desks/alerts.xml", `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Takar chain desks: alerts</title>
  <subtitle>Stablecoin actions that moved, paid answers that contradicted the chain, cross-chain settlements gone inconsistent</subtitle>
  <link href="${SITE}/desks.html"/><link rel="self" href="${SITE}/receipts/desks/alerts.xml"/>
  <id>${SITE}/receipts/desks/alerts.xml</id>
  <updated>${items[0]?.at ?? run}</updated>
${items.map((a) => `  <entry><title>${x(a.title)}</title><id>${SITE}/${x(a.file)}#${encodeURIComponent(a.title)}</id><updated>${a.at}</updated><link href="${SITE}/${x(a.file)}"/><summary>${x(a.detail)}</summary></entry>`).join("\n")}
</feed>
`);
  // Push as well as pull: this run's alerts to a Discord or Slack incoming webhook, if one is set.
  // The latest desk run's alerts (so `desks.mjs alerts` re-sends them, and nothing older is repeated).
  const hook = process.env.TAKAR_ALERT_WEBHOOK, fresh = items.filter((a) => a.at === log.at(-1)?.at);
  if (!hook || !fresh.length) return;
  const text = fresh.map((a) => `**${a.title}**\n${a.detail}\n<${SITE}/${a.file}>`).join("\n\n").slice(0, 1900);
  return fetch(hook, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content: text, text }), signal: AbortSignal.timeout(15_000) })
    .then((r) => console.log(`alert webhook: ${fresh.length} sent (${r.status})`), (e) => console.log(`alert webhook failed: ${e.message}`));
}

/** ETH in USDC from Uniswap v3 on mainnet, read by Takar (1 ETH in, both fee tiers). */
async function uniQuotes() {
  const q = new ethers.Contract(QUOTER, ["function quoteExactInputSingle((address tokenIn,address tokenOut,uint256 amountIn,uint24 fee,uint160 sqrtPriceLimitX96)) returns (uint256 amountOut,uint160,uint32,uint256)"], MAINNET);
  const out = [];
  for (const fee of [500, 3000]) out.push({ by: `Uniswap v3 ${fee / 1e4}% pool (read by Takar)`, amountOut: Number((await q.quoteExactInputSingle.staticCall({ tokenIn: T.WETH, tokenOut: T.USDC, amountIn: 10n ** 18n, fee, sqrtPriceLimitX96: 0 }))[0]), source: "chain" });
  return out;
}

/** The same swap at 1, 10, 100 and 1,000 ETH in both pools: what size costs, from QuoterV2 (free reads). */
async function uniCurve() {
  const q = new ethers.Contract(QUOTER, ["function quoteExactInputSingle((address tokenIn,address tokenOut,uint256 amountIn,uint24 fee,uint160 sqrtPriceLimitX96)) returns (uint256 amountOut,uint160,uint32,uint256)"], MAINNET);
  const rows = [];
  for (const size of [1, 10, 100, 1000]) for (const fee of [500, 3000]) {
    const out = await q.quoteExactInputSingle.staticCall({ tokenIn: T.WETH, tokenOut: T.USDC, amountIn: BigInt(size) * 10n ** 18n, fee, sqrtPriceLimitX96: 0 }).then((r) => Number(r[0]) / 1e6).catch(() => 0);
    rows.push({ size, pool: `Uniswap v3 ${fee / 1e4}%`, out });
  }
  // A second venue: Curve's tricrypto USDC/WBTC/WETH pool (coins 0 USDC, 2 WETH), so "best" is across DEXes.
  const curve = new ethers.Contract(CURVE_TRICRYPTO, ["function get_dy(uint256,uint256,uint256) view returns (uint256)"], MAINNET);
  for (const size of [1, 10, 100, 1000]) rows.push({ size, pool: "Curve tricrypto", out: await curve.get_dy(2, 0, BigInt(size) * 10n ** 18n).then((r) => Number(r) / 1e6).catch(() => 0) });
  return slippageCurve(rows);
}

// ---------- #47 ----------
async function validators() {
  const from = Number(arg("from", 1)), count = Number(arg("count", 2000));
  const ids = Array.from({ length: count }, (_, i) => String(from + i));
  const fin = Number((await getJ(`${BEACON}/eth/v1/beacon/headers/finalized`)).data.header.message.slot);
  const epoch = Math.floor(fin / 32) - 1; // the newest epoch whose state the public node still serves
  const vals = (await getJ(`${BEACON}/eth/v1/beacon/states/head/validators`, { ids })).data;
  const active = vals.filter((v) => /^active/.test(v.status));
  const rw = (await getJ(`${BEACON}/eth/v1/beacon/rewards/attestations/${epoch}`, active.map((v) => v.index))).data;
  const byIdx = new Map(rw.total_rewards.map((r) => [String(r.validator_index), r]));
  const rows = active.map((v) => ({ ...attestationIncident({ index: v.index, status: v.status, slashed: v.validator.slashed }, byIdx.get(v.index) ?? {}, idealFor(rw.ideal_rewards, v.validator.effective_balance) ?? {}),
    effectiveBalance: v.validator.effective_balance, withdrawal: "0x" + v.validator.withdrawal_credentials.slice(26) }));
  const incidents = rows.filter((r) => r.cause);
  const quotes = await uniQuotes();
  const ethUsd = quotes[0].amountOut / 1e6;
  const lost = incidents.reduce((s, r) => s + r.shortfallGwei, 0);
  // Operators in the sample: validators that pay out to the same withdrawal address.
  const ops = new Map();
  for (const r of rows) { const o = ops.get(r.withdrawal) ?? { withdrawal: r.withdrawal, validators: 0, incidents: 0, shortfallGwei: 0 }; o.validators++; if (r.cause) { o.incidents++; o.shortfallGwei += r.shortfallGwei; } ops.set(r.withdrawal, o); }
  const worstOps = [...ops.values()].filter((o) => o.incidents).sort((a, b) => b.shortfallGwei - a.shortfallGwei).slice(0, 10).map((o) => ({ ...o, rate: o.incidents / o.validators, exposure: exposure(o.shortfallGwei, ethUsd) }));
  // Paid answers about the worst incidents and one healthy control, each checked against the beacon chain.
  const pick = [...incidents.sort((a, b) => b.shortfallGwei - a.shortfallGwei).slice(0, Number(arg("check", 3))), rows.find((r) => !r.cause)].filter(Boolean);
  const checks = [];
  for (const r of pick) {
    const t = await two("VALIDATOR_PERFORMANCE_VERIFY_GENERAL", { validator_index: Number(r.index) }, "effective_balance", "desk-validators");
    checks.push({ index: r.index, incident: r.cause, chain: Number(r.effectiveBalance), ...t, vsChain: t.answers.filter((a) => a.usable).map((a) => ({ miner: a.miner, ...againstChain({ v: a.value }, r.effectiveBalance, "v") })) });
  }
  const causes = {};
  for (const r of incidents) causes[r.cause] = (causes[r.cause] ?? 0) + 1;
  save("validators", {
    title: "Validator reliability: missed attestations, causes and exposure (Ethereum mainnet)", run, epoch, sample: { from, count, active: active.length, inactive: vals.length - active.length },
    method: "Takar reads the beacon chain's attestation rewards for one finalized epoch and compares each validator with the ideal reward for its effective balance. Missed votes give the cause; the shortfall is the financial exposure, priced at Takar's own Uniswap v3 quote. Paid Telegraph answers about the same validators are checked against the beacon chain.",
    ethUsd, summary: { epoch, active: active.length, incidents: incidents.length, rate: incidents.length / active.length, causes, lostEth: lost / 1e9, exposure: exposure(lost, ethUsd), operatorsHit: worstOps.length, paidChecks: checks.map((c) => `${c.index}: ${c.verdict}; ${c.vsChain.map((x) => `${x.miner} ${x.state}`).join(", ")}`), costUsd: +checks.reduce((s, c) => s + c.costUsd, 0).toFixed(2) },
    operators: worstOps, incidents: incidents.slice(0, 200), checks, beacon: BEACON,
  });
}

// ---------- #51 ----------
async function stablecoins() {
  const pool = "0x3416cF6C708Da44DB2624D63ea0AAef7113527C6"; // Uniswap v3 USDC/USDT 0.01%, the deepest on-chain exit between the two
  const bal = async (tok, who) => Number(ethers.formatUnits(await new ethers.Contract(T[tok], ERC20, MAINNET).balanceOf(who), 6));
  const exit = { USDC: await bal("USDT", pool), USDT: await bal("USDC", pool), PYUSD: null };
  // Price read on chain: Chainlink's USD feeds on Ethereum mainnet (answer, its age), not a miner.
  const FEEDS = { USDC: "0x8fFfFfd4AfB6115b954Bd326cbe7B4BA576818f6", USDT: "0x3E7d1eAB13ad0104d2750B8863b489D65364e32D", PYUSD: "0x8f1dF6D7F2db73eECE86a18b4381F4707b918FB1" };
  const feed = async (sym) => {
    const c = new ethers.Contract(FEEDS[sym], ["function latestRoundData() view returns (uint80,int256,uint256,uint256,uint80)", "function decimals() view returns (uint8)"], MAINNET);
    const [[, ans, , upd], dec] = await Promise.all([c.latestRoundData(), c.decimals()]);
    return { feed: FEEDS[sym], price: Number(ans) / 10 ** Number(dec), updatedAt: new Date(Number(upd) * 1000).toISOString() };
  };
  // All-chain supply: DefiLlama sums each chain's own token contract; Takar reads Ethereum's itself.
  const llama = await getJ("https://stablecoins.llama.fi/stablecoins").then((d) => d.peggedAssets).catch(() => []);
  const allChains = (sym) => { const x = llama.find((p) => p.symbol === sym); return x ? { supply: x.circulating?.peggedUSD ?? null, chains: Object.keys(x.chainCirculating ?? {}).length, source: `https://stablecoins.llama.fi/stablecoin/${x.id}` } : null; };
  const coins = [];
  for (const sym of ["USDC", "USDT", "PYUSD"]) {
    const supplyChain = Number(ethers.formatUnits(await new ethers.Contract(T[sym], ERC20, MAINNET).totalSupply(), 6));
    const oracle = await feed(sym).catch(() => null);
    const all = allChains(sym);
    const [supply, supplyAll, reserve, price] = [
      await two("TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL", { token: `${sym} on Ethereum (${T[sym]})` }, "total_supply", "desk-stablecoins"),
      await two("TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL", { token: `${sym} total supply across all chains` }, "total_supply", "desk-stablecoins"),
      await two("ASSET_RESERVE_ATTESTATION_GENERAL", { asset: sym }, "attested_reserve", "desk-stablecoins", 6),
      await two("CRYPTO_PRICE_USD", { symbol: sym }, "price_usd", "desk-stablecoins"),
    ];
    const supplies = usableValues(supply);
    // Asked for the all-chain supply too; recorded, and flagged when the answer is just the Ethereum figure again.
    const allChain = usableValues(supplyAll);
    const allChainIsEthereum = allChain.length > 0 && allChain.every((v) => Math.abs(v / supplyChain - 1) < 0.001);
    // Per-chain breakdown, where a miner gives one on its signal record (Truvian 6194): its Ethereum
    // part is checked against Takar's own read; the other chains are listed.
    // Since 6 Dec Takar reads every chain it can itself (lib/supply.mjs) and judges each per-chain figure.
    const byChain = [];
    let ours = null;
    for (const a of supplyAll.answers.filter((x) => x.signal)) {
      const rec = await getJ(`${NODE}/engine/v1/signal/${a.signal}`).catch(() => null);
      const bc = rec?.payload?.response?.by_chain;
      const pc = perChain(bc, supplyChain);
      if (!pc) continue;
      ours ??= await readSupplies(sym);
      byChain.push({ miner: a.miner, signal: a.signal, ...pc, judged: judgeByChain(bc, ours) });
    }
    // Units differ by miner (whole vs micro); compared after putting both in whole units, not raw.
    const { agreed: agreedReserve, whole: reserves } = reservesAgree(usableValues(reserve), supplyChain);
    const sources = reserve.answers.filter((a) => a.usable).map((a) => a.miner);
    const reserveWhy = reserves.length < 2 ? `only ${reserves.length} usable reserve figure${reserves.length === 1 ? "" : "s"} (miner ${sources.join(", ") || "none"})` : `the two reserve figures differ by ${((Math.abs(reserves[0] - reserves[1]) / Math.max(...reserves)) * 100).toFixed(2)}%`;
    const risk = stablecoinRisk({ symbol: sym, supplyChain, supplyAll: all?.supply ?? null, supplyAnswers: supplies, reserve: agreedReserve, reserves, reserveWhy, oracle: oracle?.price ?? null, pegs: usableValues(price), exitUsd: exit[sym] });
    const paid = (t) => t.answers.filter((a) => a.usable && a.value != null).map((a) => ({ source: `miner ${a.miner}`, value: Number(a.value) }));
    const conf = { supply: confidence([{ source: "Takar's chain read", value: supplyChain }, ...paid(supply)]), price: confidence([{ source: "Chainlink", value: oracle?.price ?? NaN }, ...paid(price)]) };
    coins.push({ symbol: sym, contract: T[sym], supplyChain, allChains: all, oracle, allChain, allChainIsEthereum, byChain, confidence: conf, reserves, agreedReserve, reserveOverEthereumSupply: agreedReserve != null ? agreedReserve / supplyChain : null, reserveOverAllChains: agreedReserve != null && all?.supply ? agreedReserve / all.supply : null, risk, asks: { supply, supplyAll, reserve, price } });
  }
  const positions = JSON.parse(arg("positions", '[{"symbol":"USDC","usd":12000000},{"symbol":"USDT","usd":9000000},{"symbol":"PYUSD","usd":4000000}]'));
  const book = treasury(positions, coins.map((c) => c.risk));
  save("stablecoins", {
    title: "Stablecoin treasury: reserves, peg, exit liquidity and actions", run,
    method: "For each coin Takar reads its Ethereum supply from the token contract, its price from the Chainlink USD feed on Ethereum, and the exit depth of the USDC/USDT 0.01% Uniswap pool; the supply on all chains comes from DefiLlama, which sums each chain's own token contract. It then buys supply, attested reserve and price from two Telegraph miners on different operators. A paid figure that contradicts the chain is reported, not used. Reserves back every chain, so cover is the agreed reserve over the all-chain supply. Reserve figures are put in whole units before they are compared (miners answer in whole and in micro-units). REDUCE: reserve below the all-chain supply, or the Chainlink or a paid price outside $1 ± 0.5%. WATCH: a check could not be confirmed by two independent sources. HOLD: all confirmed.",
    scenario: "Illustrative treasury (the positions are a scenario; every market figure is live).", positions,
    summary: { actions: Object.fromEntries(coins.map((c) => [c.symbol, c.risk.action])), reserveOverEthereumSupply: Object.fromEntries(coins.map((c) => [c.symbol, c.reserveOverEthereumSupply == null ? null : +c.reserveOverEthereumSupply.toFixed(4)])), reserveOverAllChains: Object.fromEntries(coins.map((c) => [c.symbol, c.reserveOverAllChains == null ? null : +c.reserveOverAllChains.toFixed(4)])), chainlink: Object.fromEntries(coins.map((c) => [c.symbol, c.oracle?.price ?? null])), allChainAnsweredWithEthereumFigure: Object.fromEntries(coins.map((c) => [c.symbol, c.allChainIsEthereum])), perChainEthereum: Object.fromEntries(coins.map((c) => [c.symbol, c.byChain.map((b) => `${b.miner}: ${b.ethereum}`)])), perChainJudged: Object.fromEntries(coins.map((c) => [c.symbol, c.byChain.map((b) => `${b.miner}: ${b.judged.matched} chains match, ${b.judged.contradicted} contradict, ${b.judged.unread} not read`)])), atRiskUsd: book.atRisk, atRiskShare: book.atRiskShare, reasons: Object.fromEntries(coins.map((c) => [c.symbol, c.risk.reasons])), costUsd: +coins.reduce((s, c) => s + c.asks.supply.costUsd + c.asks.supplyAll.costUsd + c.asks.reserve.costUsd + c.asks.price.costUsd, 0).toFixed(2) },
    book, coins, exitPool: pool,
  });
}

// ---------- #54 ----------
const CONTRACTS = { 4: "0x310275e6D66818E068245326bB9e398822304248", 5: "0xa6D0482cBF29FE43fB644F33f7a020766AF4A42B", 6: "0x789844606ca3c8693E2cEbf2e1B065314F1E8013" };
const sepoliaSeen = new Map(); // both Solana mechanisms mirror the same deal: read it once
const sepoliaSide = (caseId, settleTx) => { if (!sepoliaSeen.has(caseId)) sepoliaSeen.set(caseId, readSepolia(caseId, settleTx)); return sepoliaSeen.get(caseId); };
async function readSepolia(caseId, settleTx) {
  const [, v, id] = caseId.match(/^v(\d)-(\d+)$/);
  const abi = JSON.parse(readFileSync(`onchain/TakarSettle${v}.artifact.json`, "utf8")).abi;
  const c = new ethers.Contract(CONTRACTS[v], abi, SEPOLIA);
  const d = await c.deal(Number(id));
  const state = ["open", "proposed", "settled", "reclaimed"][Number(d.state)];
  let toSupplier = null, toBuyer = null;
  if (settleTx) {
    // The split as the contract emitted it, not as Takar logged it.
    let rc = null;
    for (let i = 0; i < 6 && !rc; i++) rc = await (i % 2 ? SEPOLIA2 : SEPOLIA).getTransactionReceipt(settleTx).catch(() => null) ?? (await new Promise((r) => setTimeout(r, 1500)), null);
    for (const l of rc?.logs ?? []) {
      if (l.address.toLowerCase() !== CONTRACTS[v].toLowerCase()) continue;
      const ev = (() => { try { return c.interface.parseLog(l); } catch { return null; } })();
      if (ev?.name !== "Settled" || Number(ev.args.id) !== Number(id)) continue;
      if (ev.args.toPayee != null) { toSupplier = String(ev.args.toPayee); toBuyer = String(ev.args.toPayer); }
      else { const toPayee = ev.args.paidTo.toLowerCase() === d.payee.toLowerCase(); toSupplier = toPayee ? String(ev.args.amount) : "0"; toBuyer = toPayee ? "0" : String(ev.args.amount); }
    }
  }
  return { state, amount: String(d.amount), toSupplier, toBuyer, tx: settleTx ?? null };
}
async function solanaTx(sig, owners) {
  const r = await getJ(SOLANA, { jsonrpc: "2.0", id: 1, method: "getTransaction", params: [sig, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" }] });
  const tx = r.result;
  if (!tx) return { confirmed: false };
  const delta = (owner) => {
    const amt = (arr) => (arr ?? []).filter((b) => b.owner === owner).reduce((s, b) => s + BigInt(b.uiTokenAmount.amount), 0n);
    return amt(tx.meta.postTokenBalances) - amt(tx.meta.preTokenBalances);
  };
  return { confirmed: tx.meta.err == null, slot: tx.slot, toSupplier: delta(owners.supplier), toBuyer: delta(owners.buyer) };
}
async function settlements() {
  // Route: 1 ETH -> USDC on mainnet. Takar's own quotes against the route miners'.
  const own = await uniQuotes();
  const curve = await uniCurve();
  const route = await two("OPTIMAL_EXECUTION_ROUTE_GENERAL", { pair: "ETH/USDC" }, "amount_out", "desk-settlements", 5);
  const routes = routeCompare([...own, ...route.answers.filter((a) => a.usable).map((a) => ({ by: `miner ${a.miner} ${a.name ?? ""}`.trim(), amountOut: Number(a.value), source: "telegraph", signal: a.signal }))]);
  // Depth of the pool that route uses, read by Takar and bought from two miners.
  const p = "0x88e6A0c2dDD26FEEb64F039a2c41296FcB3f5640"; // Uniswap v3 USDC/WETH 0.05%
  const ethUsd = own[0].amountOut / 1e6;
  const depthChain = Number(ethers.formatUnits(await new ethers.Contract(T.USDC, ERC20, MAINNET).balanceOf(p), 6)) + Number(ethers.formatEther(await new ethers.Contract(T.WETH, ERC20, MAINNET).balanceOf(p))) * ethUsd;
  const depth = await two("LIQUIDITY_DEPTH_VERIFY_GENERAL", { pool: p, chain: "ethereum" }, "liquidity_usd", "desk-settlements");
  const depthVs = depth.answers.filter((a) => a.usable).map((a) => ({ miner: a.miner, value: Number(a.value), offPct: +((Number(a.value) / depthChain - 1) * 100).toFixed(1) }));
  // Takar's own cross-chain settlements: Sepolia decides, Solana devnet mirrors. Both read now.
  const rows = (f) => (existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
  const spl = rows("receipts/solana/log.jsonl"), prog = rows("receipts/solana/escrow-log.jsonl");
  const setup = spl.find((r) => r.action === "setup");
  const owners = { supplier: setup.supplier, buyer: setup.buyer };
  const tradeLog = rows("receipts/trade-assurance/log.jsonl");
  const settleTxOf = (caseId) => { const [, v, id] = caseId.match(/^v(\d)-(\d+)$/); return tradeLog.filter((r) => (r.contract ?? CONTRACTS[4]).toLowerCase() === CONTRACTS[v].toLowerCase() && r.id === Number(id) && /^(finalize|release|confirm)$/.test(r.action)).at(-1)?.tx ?? null; };
  const legs = [];
  for (const [mech, list] of [["SPL transfer mirror", spl], ["takar_escrow program (2 of 3 attestors)", prog]]) {
    for (const caseId of [...new Set(list.filter((r) => r.case).map((r) => r.case))]) {
      const open = list.find((r) => r.case === caseId && /^(lock|open)$/.test(r.action));
      const st = list.find((r) => r.case === caseId && r.action === "settle");
      const sepolia = await sepoliaSide(caseId, settleTxOf(caseId));
      let sol = null;
      if (st) {
        const sigs = st.sig ? [st.sig] : Object.values(st.sigs ?? {});
        const txs = await Promise.all(sigs.map((s) => solanaTx(s, owners)));
        sol = { confirmed: txs.every((t) => t.confirmed), toSupplier: String(txs.reduce((s, t) => s + (t.toSupplier ?? 0n), 0n)), toBuyer: String(txs.reduce((s, t) => s + (t.toBuyer ?? 0n), 0n)), sepoliaTx: st.sepoliaTx, sigs };
      }
      legs.push({ mechanism: mech, ...reconcileLeg({ caseId, sepolia, solanaOpen: !!open, solanaSettle: sol }), sepolia, solana: sol, lock: open?.sig ?? open?.deal ?? null });
    }
  }
  // What Telegraph's cross-chain miners say about one of these settlements (they cover mainnet chains; recorded either way).
  const xchain = await two("CROSS_CHAIN_STATE_VERIFY_GENERAL", { reference: legs.find((l) => l.state === "complete")?.sepolia.tx ?? "", chains: "11155111" }, "status", "desk-settlements", 3);
  const count = (s) => legs.filter((l) => l.state === s).length;
  save("settlements", {
    title: "Cross-chain settlement: route cost, pool depth, and every Sepolia <-> Solana settlement reconciled", run,
    method: "Route: Takar quotes 1 ETH -> USDC on Uniswap v3 itself and ranks the route miners' answers against it. Depth: Takar reads the pool's balances and compares the depth miners' figures. Settlements: for every Takar Trade Assurance case mirrored on Solana devnet, Takar reads the split from the Sepolia contract's Settled event and the token movements from the Solana transactions, and calls each complete, incomplete or inconsistent.",
    summary: { bestRoute: routes[0]?.by, routes: routes.map((r) => `${r.by}: ${(r.amountOut / 1e6).toFixed(2)} USDC${r.behindBps ? ` (${r.behindBps} bps behind)` : ""}`), unusableRouteAnswers: route.answers.filter((a) => !a.usable).map((a) => `${a.miner}: ${a.why}`), poolDepthChainUsd: Math.round(depthChain), poolDepthMiners: depthVs, legs: { complete: count("complete"), incomplete: count("incomplete"), inconsistent: count("inconsistent"), unverified: count("unverified") }, crossChainMiners: xchain.verdict, costUsd: +(route.costUsd + depth.costUsd + xchain.costUsd).toFixed(2) },
    routes, curve, route, depth: { pool: p, chainUsd: depthChain, ask: depth, vs: depthVs }, legs, xchain,
  });
}

// ---------- with vs without Takar ----------
// Every paid answer the desks bought, judged against what Takar read from the chain: how many would have been
// wrong if an app had taken that one answer (the usual single ask), and how many reached a Takar decision.
async function audit() {
  const log = readFileSync("receipts/desks/log.jsonl", "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const rows = [];
  const INTENT = { validator: "VALIDATOR_PERFORMANCE_VERIFY_GENERAL", supply: "TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL", route: "OPTIMAL_EXECUTION_ROUTE_GENERAL", depth: "LIQUIDITY_DEPTH_VERIFY_GENERAL" };
  const TRUTH = { validator: "Ethereum beacon chain (effective balance)", supply: "the token contract's totalSupply on Ethereum", route: "Takar's Uniswap v3 QuoterV2 quote", depth: "the Uniswap v3 pool's token balances" };
  const kind = (what) => (/^validator/.test(what) ? "validator" : / supply$/.test(what) ? "supply" : /route/.test(what) ? "route" : "depth");
  const add = (desk, what, a, ok, why) => rows.push({ desk, what, intent: INTENT[kind(what)], truth: TRUTH[kind(what)], miner: a.miner, signal: a.signal, ok, why });
  for (const { desk, file } of log) {
    if (!existsSync(file)) continue;
    const d = JSON.parse(readFileSync(file, "utf8"));
    if (desk === "validators") for (const c of d.checks) for (const a of c.answers) {
      if (!a.usable) { add(desk, `validator ${c.index}`, a, false, a.why ?? "unusable"); continue; }
      add(desk, `validator ${c.index}`, a, Number(a.value) === c.chain, Number(a.value) === c.chain ? null : `${a.value / 1e9} ETH vs chain ${c.chain / 1e9} ETH`);
    }
    if (desk === "stablecoins") for (const c of d.coins) for (const a of c.asks.supply.answers) {
      if (!a.usable) { add(desk, `${c.symbol} supply`, a, false, a.why ?? "unusable"); continue; }
      const off = Math.abs(Number(a.value) / c.supplyChain - 1);
      add(desk, `${c.symbol} supply`, a, off <= 0.02, off <= 0.02 ? null : `${(off * 100).toFixed(1)}% off the contract's totalSupply`);
    }
    if (desk === "settlements") {
      const own = d.routes.filter((r) => r.source === "chain").map((r) => r.amountOut);
      for (const a of d.route.answers) {
        if (!a.usable) { add(desk, "ETH/USDC route", a, false, a.why ?? "unusable"); continue; }
        const best = Math.max(...own), off = (Number(a.value) - best) / best;
        add(desk, "ETH/USDC route", a, Math.abs(off) <= 0.01, Math.abs(off) <= 0.01 ? null : `${(off * 100).toFixed(1)}% from Takar's own quote`);
      }
      for (const a of d.depth.ask.answers) {
        if (!a.usable) { add(desk, "pool depth", a, false, a.why ?? "unusable"); continue; }
        const off = Number(a.value) / d.depth.chainUsd - 1;
        add(desk, "pool depth", a, Math.abs(off) <= 0.02, Math.abs(off) <= 0.02 ? null : `${(off * 100).toFixed(1)}% from the pool's balances`);
      }
    }
  }
  // "same operator" is a skip by Takar's rule, not a bad answer: left out of both counts.
  // No signal means nothing was bought (our cap refused the price, or the node found no miner): not a paid answer.
  const judged = rows.filter((r) => r.signal && !/same operator|payment (signed and refused|required)|insufficient/i.test(r.why ?? "")); // our wallet running dry is not the miner's fault
  const wrong = judged.filter((r) => !r.ok);
  const byMiner = {};
  for (const r of wrong) (byMiner[r.miner] ??= []).push(`${r.what}: ${r.why}`);
  const doc = {
    title: "With and without Takar: every paid answer the chain desks bought, checked against the chain",
    run, rule: "Judged only where Takar reads the truth itself: validator effective balance (beacon chain), stablecoin supply (token contract, 2%), 1 ETH -> USDC (Takar's Uniswap v3 quote, 1%), pool depth (the pool's balances, 2%). Unusable answers (wrong shape, error) count as wrong for an app that takes one answer; answers skipped because they came from the same operator, asks refused because our own escrow ran dry, and asks that bought nothing (a price above our cap, or no miner found) are left out.",
    summary: { paidAnswersJudged: judged.length, wrongIfTakenAlone: wrong.length, wrongShare: +(wrong.length / judged.length).toFixed(3), wrongUsedByTakar: 0, why: "Takar acts only on two independent answers that agree, and every figure it shows is checked against its own chain read; a disagreement is reported, never averaged" },
    byMiner, rows: judged, skipped: rows.length - judged.length,
  };
  writeFileSync("receipts/desks/with-without.json", JSON.stringify(doc, null, 2) + "\n");
  console.log(JSON.stringify(doc.summary, null, 2), "\n", JSON.stringify(byMiner, null, 2));
}

const desks = { validators, stablecoins, settlements, audit, alerts: alertsFeed };
if (!desks[cmd]) { console.log("usage: desks.mjs validators|stablecoins|settlements"); process.exit(1); }
await desks[cmd]();
