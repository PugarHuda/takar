# Takar

[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/PugarHuda/takar/badge)](https://scorecard.dev/viewer/?uri=github.com/PugarHuda/takar) [![npm provenance](https://img.shields.io/npm/v/takar-mcp?label=takar-mcp)](https://www.npmjs.com/package/takar-mcp)

**Machines with a budget line.** Every unit in a fleet has an intelligence budget. Before it acts, it buys the checks its task needs through [Telegraph](https://telegraphprotocol.com)'s ranked market, holds each answer against an independent instrument reading, and decides **GO / HOLD / ABORT**. Every input carries an on-chain receipt.

*Takar* is Indonesian for "to measure out": how much intelligence a machine buys, and how far that intelligence can be trusted.

**Board (no wallet needed):** https://takar-telegraph.vercel.app

Built for Telegraph Hackathon Season II, which pays cash prizes. One repo covers all three tracks:

| Part | Track | Where |
|---|---|---|
| Fleet | Apps, **Mission 11** Autonomous Systems | this page, `lib/fleet.mjs` |
| Forecast scorecard | Apps, **Mission 13** Asset Management | `lib/scorecard.mjs`, `receipts/scorecard.json` |
| Country note priced per fact | Apps, **Mission 05** Conflict Intelligence | `lib/brief.mjs`, `briefs/`, `receipts/brief-*.json` |
| Takar Settle v2, conditional escrow and drought cover (two-miner quorum, NASA POWER check, dispute window) | Apps, **Missions 14** Web3 & DeFi and **06** Resources & Agriculture | `onchain/`, `scripts/settle.mjs` |
| Takar Outcome miner | Miners, EVENT_OUTCOME_RESOLUTION_GENERAL | `api/resolve.js`, `lib/outcome.mjs` |
| Takar Outcome evaluator (rejected by the network, kept as a negative result) | Evaluators, EVENT_OUTCOME_RESOLUTION | [`evaluator/`](evaluator/README.md) |
| takar-mcp | MCP on npm (takar-mcp 0.8.0 (published from GitHub Actions with npm Trusted Publishing and provenance, no npm token)), twelve tools, no key or wallet needed to start | [`mcp/`](mcp/README.md), `npx -y takar-mcp` |

Reviewers: start at [JUDGE.md](JUDGE.md), which opens with what each app does **with and without** a second opinion.

### Season II Part 2 (17 Dec 2026 – 1 Jan 2027)

| Part | Track | Where |
|---|---|---|
| Seven chain-read miners (ids 7005–7011): gas, tx lookup, wallet balance, archive state, validator, token supply, pool depth. Native balances and recent account state are **Merkle-proven** (`eth_getProof` from one node, walked in the miner against the state root from another); an invalid proof refuses the answer | Miners, Mission 14 Web3 & DeFi | [`lib/chainminers.mjs`](lib/chainminers.mjs), `api/chain.js`, [`miner/chain/`](miner/chain), live page [chain.html](https://takar-telegraph.vercel.app/chain.html) |
| Evaluation material from immutable chain facts (past transactions, account state at past blocks) with realistic wrong answers in the same wording as the right ones | Evaluation Pool, ONCHAIN_TX_LOOKUP / ONCHAIN_METRIC_VERIFY | [`scripts/onchain-material.mjs`](scripts/onchain-material.mjs), [`evaluator/data/onchain/`](evaluator/data/onchain) |
| ONCHAIN_TX_LOOKUP evaluator adapter (lora-v2 on the MiniCheck foundation) | Evaluator Adapters | [`ADAPTER-HANDOFF.md`](ADAPTER-HANDOFF.md), [`evaluator/space/`](evaluator/space) |
| Telegraph MCP evidence: official server driven over stdio, every JSON-RPC call kept | all tracks | [`scripts/mcp-evidence.mjs`](scripts/mcp-evidence.mjs), [`receipts/mcp/`](receipts/mcp) |

Progress and commands: [PART2.md](PART2.md).

[![test](https://github.com/PugarHuda/takar/actions/workflows/test.yml/badge.svg)](https://github.com/PugarHuda/takar/actions/workflows/test.yml)

> **Network:** Ethereum Sepolia testnet with test USDC. The fleet in `fleet.json` is **simulated**: the units, tasks and limits are illustrative. Every Telegraph purchase, settlement and airport-station reading in this repository is real.

## For other teams (free, testnet)

| Use | How |
|---|---|
| A second opinion inside your Mind (Minds agents) | Three messages, no key or wallet: [docs/MINDS.md](docs/MINDS.md). |
| Second opinion on any intent | `POST /api/second-opinion {intent, params, client?}`, the Minds Bazaar Skill "Takar Second Opinion", or `npx -y takar-mcp` (set `TAKAR_PAYER_KEY` to pay from your own escrow, no limit). Every call is an EAS attestation: `GET /api/feed`. |
| Event outcomes for your app (our miner) | Ask Takar Outcome by id through the node, paid like any ask: `POST https://devnode.telegraphprotocol.com/engine/v1/ask/6114` with `{"intent":"EVENT_OUTCOME_RESOLUTION_GENERAL","params":{"event":"Did TSG Hoffenheim win the match against FSV Mainz 05 on 2024-12-01?"}}` (x402, $0.01 test USDC). Prices, Fed decisions, recessions and dated games are settled from data by code; anything it cannot prove comes back `unresolved`, never a guess (`docs/RESOLVERS.md`). Free to try without a wallet: `GET https://takar-outcome.vercel.app/api/resolve?event=...` |
| Second opinion in CI (GitHub Action) | `- uses: PugarHuda/takar@main` with `intent`, `params` (JSON) and `fields`; the job fails unless two operators agree, and the step summary lists both Telegraph signals. Self-test: `.github/workflows/action-selftest.yml` (passed 22 Nov, verdict `agree`). |
| Which miner to trust | `GET /api/reputation?intent=`; add your own evidence [on easscan](https://sepolia.easscan.org/attestation/attestWithSchema/0x351bc4ecf778660c8de0d42eb111e758469e1fe5ffc1b993899e399c9c056741). |
| Why did my miner score that | `GET /api/miner?id=` (`&format=svg` for a README badge). |
| Who really runs the miners | [network.html](https://takar-telegraph.vercel.app/network.html), `GET /api/network?view=operators` (miners grouped by fee address; per intent, how many operators a buyer can actually choose from), `view=disagreement` (how often miners from different operators disagree, from the EAS feed), `view=signal&hash=0x…` (a signal on the node, in our ledger, and inside an EAS-anchored Merkle root recomputed from the file). |
| Known-answer test of the top miners | `node --env-file=.env scripts/trap-run.mjs` puts six settled markets to the top-ranked EVENT_OUTCOME miners and ours; `scripts/attest.mjs --send` writes the grades to the reputation schema. 22 Nov: three miners 6/6, one top-4 miner failed every ask (`receipts/trap-2026-11-22.json`). |
| Gold Rush dossier for a Queensland mine | [goldrush.html](https://takar-telegraph.vercel.app/goldrush.html) (9 mines, PDF/Markdown/signed JSON, any other mine live and unsigned; tenure, native title category, real-terms gold price), `GET /api/dossier?mine=`. |
| Stake behind answers | TakarBond (Sepolia `0x61d77f40752f839756f8cDb9485c4A3D12E0C904`): stake behind your miner id with `node scripts/bond.mjs stake --miner <id> --amount 1`; a desk-proven wrong answer pays its buyer from the stake. TakarBond2 (`0x533eba10dEbb75530fDBC770162Ed9417DE9278f`) lets anyone file a claim with a 0.2 USDC bond, endorsed by a verifier. `POST /api/second-opinion` with `"insured": true` asks only staked miners. |
| Which miners are on watch | `GET /api/reputation?intent=` returns `status`: `watch` (asked later) or `over_budget` (last resort), from the open record; shown on [desks.html#standing](https://takar-telegraph.vercel.app/desks.html#standing). |
| Per-chain stablecoin supply, checked | `lib/supply.mjs` reads USDC, USDT and PYUSD on Ethereum, Base, Arbitrum, OP, Polygon, BNB and Solana and judges a miner's per-chain breakdown chain by chain (Truvian 6194 today). |
| How concentrated Telegraph is | Nakamoto coefficient per intent and overall on [network.html](https://takar-telegraph.vercel.app/network.html): **1** on 7 Dec (one fee address runs 74% of 2,265 miners). |
| Is Takar up and right | [status.html](https://takar-telegraph.vercel.app/status.html): the Takar Outcome miner probed hourly with settled questions (answered and right, last 24 h and 7 days), each desk's last run, and the latest run of every scheduled job. |
| Is our log still append-only | `GET /api/network?view=audit` recomputes every ledger root anchored on EAS; `?view=miners` gives answered and complete rates per miner from what Takar paid for. |
| Verify before acting, in OpenClaw or Hermes | [integrations/](integrations/README.md): `takar-mcp` as a Hermes MCP server or through mcporter, and a `takar-verify` skill that says when to check and what to do with agree, disagree and insufficient. |
| Trade Assurance (Alibaba-style, with Praman) | [trade.html](https://takar-telegraph.vercel.app/trade.html) and the [3-minute video](https://takar-telegraph.vercel.app/media/takar-trade-assurance.mp4): HOLD while the ship is at sea, REVIEW → panel → paid, and a supplier dispute settled as a 0.96 / 0.04 split on [TakarSettle5](https://sepolia.etherscan.io/address/0xa6D0482cBF29FE43fB644F33f7a020766AF4A42B) with the bond going to the buyer. Suppliers are screened three ways: Takar's own pair, Praman's screen and Cachet (miner 6209), which cites the official list entry and its date. `scripts/trade-assurance.mjs`, rules in `lib/trade.mjs`. |
| Escrow that needs two resolvers and a dispute bond | [TakarSettle v3](https://sepolia.etherscan.io/address/0xf977660CD28704Fa97D8f6B72835646F62E2502b) and v4 with escalation to the full panel ([0x2A61…2aBd](https://sepolia.etherscan.io/address/0x2A615f7D3E52e9Ee68AB8CaaE3385bcbACCB2aBd)), `scripts/settle3.mjs [--v4]`. Source verified on [Sourcify](https://repo.sourcify.dev/11155111/0x2A615f7D3E52e9Ee68AB8CaaE3385bcbACCB2aBd). |

### Before your agent acts: ten lines

```js
const r = await fetch("https://takar-telegraph.vercel.app/api/second-opinion", {
  method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ intent: "CRYPTO_PRICE_USD", params: { symbol: "ETH" }, fields: ["price_usd"], client: "your-app" }),
}).then((x) => x.json());
// agree: two operators gave the same answer; band is the range they span, so act on the cautious side.
// disagree or insufficient: do not act on one answer. independence.level says whether the two even read different sources.
if (r.verdict === "agree" && !/shared upstream|identical values/.test(r.independence.level)) act(r.band.price_usd.low);
else hold(r.verdict, r.differ, r.independence);
```

Our miner is also used directly: Gainsay (another team's prediction-market checker) asks Takar Outcome for NFL and Champions League evidence since 22 Nov.

## What it does

```
unit task ──► plan: which intents this task needs
          ──► buy each through POST /engine/v1/ask ($0.01 via escrow or x402, receipt)
          ──► unusable answer? re-buy from the next-ranked miner (within budget), record who failed
          ──► hold it against the nearest airport station (METAR)
          ──► GO / HOLD / ABORT  +  cost of intelligence per operating hour
```

| Unit type | Buys | Decides on |
|---|---|---|
| `drone` | `STORM_ALERT_GENERAL` from **two different miners** | both must agree on flyability and the gust limit; then a live station-wind check (or a labelled model reading where no station is in range, which can only hold) |
| `field-robot` | `WEATHER_FORECAST_GENERAL` + `WEATHER_FORECAST_VERIFY_GENERAL` (yesterday) | rain probability over the work window, and yesterday's recorded rain |
| `rover` | `ROUTE_ETA_GENERAL` + `STORM_ALERT_GENERAL` at the destination | route time within the shift, storm risk on arrival |

**The rules fail closed.** None of these can produce a GO:
- an unreadable answer
- an exhausted budget
- a station that measures more wind than the limit

When a station contradicts a miner, the contradiction is recorded next to the decision.

## Run it

Requires Node 20+.

```bash
npm install
cp .env.example .env              # put a TESTNET key in AGENT_PRIVATE_KEY
npm run status                    # balances, sends nothing
npm run fund                      # mint test USDC, swap a little to MACHINA, fund escrow (testnet only)
npm test                          # 803 offline checks
npm run fleet                     # one fleet tick, about $0.10 of test USDC
npm run scorecard                 # Mission 13, signed scorecard (two miners per market)
npm run brief -- briefs/india-pakistan-2025.json   # Mission 05, a note priced per fact
npm run settle -- run             # Missions 14 / 06: propose, then finalize after the dispute window
npm run first-ask -- Makassar 2026-11-15   # one paid recorded-weather ask vs METAR
```

Spending limits are enforced in code, not trusted to the server:
- The signer refuses any 402 challenge over $0.10.
- It refuses any token other than the test USDC.
- It refuses any chain other than Ethereum Sepolia.
- Each unit has its own `budgetUsd`.

## Evidence

- **Purchases:** `receipts/ledger.jsonl` records every purchase, including failures and refusals. Each line carries the intent, params, miner, signal hash, settlement tx and the shaped result. Check any line with:
  - `https://sepolia.etherscan.io/tx/<settlementTx>`
  - `GET https://devnode.telegraphprotocol.com/engine/v1/signal/<signalHash>`
- **Decisions:** `receipts/decisions.jsonl` records every fleet decision, with its reasons, the station reading, and the cost per operating hour.
- **Against a frontier model:** `receipts/frontier-compare.json` (`scripts/frontier-compare.mjs`). On 67 settled questions (prices, Fed decisions, recessions, 2024-25 match results), each model got the bare question with no tools and could say unknown:
  - Claude Opus 5.5: 57 right, 4 wrong.
  - Takar Outcome: 57 right, 1 wrong, with the source row named for each answer.
  - Claude Haiku 5.5: 17 right.
- **Evaluation material:** `evaluator/*-pairs.mjs`. Preference pairs from public sources for six Telegraph intents whose pools were short of material: game results, sports scores, loan rates, storm alerts, URL safety and invoice reconciliation. 22 Nov, 617 rows sent.

## What the receipts found (17 Nov 2026)

- **The #1-ranked `STORM_ALERT` miner ignores the location.** Routed asks for Makassar, Palangka Raya and Bandung all came back with Tropical Cyclone AKVAN-26 in India. Once, the node shaped that answer into `peak_gust_kmh: 296` for Bandung. Reported with receipts: [telegraphprotocol/bounties#211](https://github.com/telegraphprotocol/bounties/issues/211).
- **One storm answer was charged but empty.** The next-ranked miner answered Palangka Raya with every field null.
- **Station data disagreed with a recorded-weather answer.** For Makassar on 15 Nov, a miner reported a 31.9 °C high. The Hasanuddin airport station (METAR WAAA, 49 reports) recorded 34 °C.
- **Two independent sources agreed and the drone flew.** For the Makassar drone, the miner's storm answer forecast a 22.3 km/h gust and the WAAA station measured 17 km/h.

## Takar Outcome: a miner that refuses to guess

Takar Outcome is a Telegraph miner for `EVENT_OUTCOME_RESOLUTION_GENERAL` (registration 5295, slug `takar-outcome`). It answers "did X happen / who won X" from Wikipedia text.

A model proposes the answer, and code decides whether that answer stands:
- The evidence must be a sentence copied word for word from a single cited page.
- That quote, together with the page's title, must name the asked event.
- For "who won" questions, the winner must appear inside the quote.
- An event whose period has not ended yet is "unresolved" before any model is called.

```bash
curl -s -X POST https://takar-outcome.vercel.app/api/resolve -H 'Content-Type: application/json' \
  -d '{"event":"Did Real Madrid win the 2024-25 UEFA Champions League?"}'
# {"outcome":"no","resolved_yes":false,"winner":"Paris Saint-Germain","evidence":"Luis Enrique's Paris Saint-Germain defeated ...","sources":[...]}
```

On eight questions the network itself asked on 16 Nov, it returned:
- seven verified answers, all correct: Verstappen won the 2025 Japanese GP, the Seahawks won Super Bowl LX, Mamdani won the NYC mayoral election, Real Madrid did not win the 2024-25 Champions League, Sinner won Wimbledon 2025, Bayern won the 2024-25 Bundesliga, and Trump won the 2024 election;
- one honest "unresolved", for the September 2025 Fed decision.

The other miners on the same questions behaved like this:
- one miner answered every question with Formula 1 race data;
- several returned null.

It runs on free OpenRouter models, falling back to the next model in the list when one is unavailable.

| File | Contents |
|---|---|
| `lib/outcome.mjs` | The rules |
| `lib/outcome.test.mjs` | Tests for the rules |
| `api/resolve.js` | The endpoint |
| `miner/takar-outcome.yaml` | The registration file |
| `scripts/register-miner.mjs` | Registration on the V2 Diamond |

## Limitations

- The fleet is simulated. No real machine acts on these decisions.
- METAR stations are airports. Some places have none in range (Palangka Raya has no METAR station within about 100 km). There the fleet reads an Open-Meteo model wind, labelled as a model: it can hold a unit, but the answer stays "unconfirmed".
- Only one STORM_ALERT miner (PREFLIGHT) gave a usable answer for Indonesian places on 21 Nov, so drones that need two agreeing miners hold. That is the rule working, and a gap in the network.
- Takar Outcome answers few of the scorecard's Manifold questions: it never guesses, and Wikipedia does not settle vague ones.
- Ranking data comes from the node's public leaderboard, which only lists intents scored in a recent epoch. Takar walks back up to 12 epochs.
- Settle v3's two resolver keys are both Takar's. On v4/v5 (the Trade Assurance panel) the third seat is Praman Desk's own wallet, and a contested deal needs it; the other two seats are still Takar's. Panels are fixed at deployment, so a new partner means a new instance. The contract cannot check on chain that a signal is Telegraph's.
- The Gold Rush dossiers read goldrush-qld-history's structured record by a direct call to its registered endpoint (the paid Telegraph answer carries text only) and check which figures appear in the paid answer.
- Testnet only. Test USDC has no value, and nothing here is paid production usage.

## Layout

```
lib/x402.mjs        x402 "exact" signer: amount cap, token check, chain match (from the Amanat project, moved to V2)
lib/telegraph.mjs   canonical asks, ranked miners, append-only ledger
lib/observe.mjs     METAR station lookup and readings (aviationweather.gov)
lib/fleet.mjs       per-unit plan, budgeted buying with fallback, GO/HOLD/ABORT rules
scripts/            fund-v2, fleet-run, first-ask
```

MIT licensed. Disclosure: this is a hackathon entry with cash prizes.
