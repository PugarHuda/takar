# For reviewers

## Three checks, three minutes

Each claim below is checked by a link, not by reading on.

1. **A paid answer taken alone is often wrong; Takar never acts on one.** [desks.html](https://takar-telegraph.vercel.app/desks.html): 54 of 296 paid Telegraph answers contradicted the chain's own figure (18.2%), and 0 of them were acted on.
2. **The record decides who is asked next, and it is public.** [`/api/reputation?intent=VALIDATOR_PERFORMANCE_VERIFY_GENERAL`](https://takar-telegraph.vercel.app/api/reputation?intent=VALIDATOR_PERFORMANCE_VERIFY_GENERAL): every verdict is an EAS attestation on Sepolia; the miners the chain caught wrong rank last.
3. **Another team relies on it.** Truvian Resolve pays Takar Outcome 6114 first; three of its paid asks are verified on the Telegraph node (see the Truvian section), and [status.html](https://takar-telegraph.vercel.app/status.html) shows 6114 probed hourly, answered and right.

**The thread through all of it:** a network score can be wrong, so Takar keeps a paid record and puts money behind it.
- **The score can be wrong.** [Scorer vs. record](https://takar-telegraph.vercel.app/network.html#sv-h) shows two cases. TxLens (6121) scores about 1.0 while 0 of 8 of its paid validator answers held up against the beacon chain. Truvian (6194) last scored 0 for this intent (epoch 111) while 15 of 18 of its supply answers matched the token contracts.
- **The record is the evidence.** Every paid answer Takar checks against the chain becomes an EAS attestation anyone can read or dispute, and the next ask goes to the miner the record favours.
- **The bond is the economics.** With [TakarBond](https://takar-telegraph.vercel.app/desks.html#bond), an operator who stakes is paid for being right and pays the buyer when the chain proves a paid answer wrong. Takar cannot slash alone.

## What changed during the submission period (4 to 8 Dec)

Development stayed open until the deadline, so here is everything added after the original 3 Dec cut-off, newest last. Each item is live and tested; details are further down.

| Date | Added | Where |
|---|---|---|
| 5 Dec | **TakarBond**: operators stake behind a miner id; a desk-proven wrong answer pays its buyer; contested claims need every verifier, including Praman's seat | [desks.html#bond](https://takar-telegraph.vercel.app/desks.html#bond), `onchain/src/TakarBond.sol` |
| 5 Dec | `/api/second-opinion` names the stake behind each answering miner | `api/second-opinion.js` |
| 6 Dec | **Takar × Truvian**: the #51/#54 desks ask Truvian's 6194 first (a pin that lapses if it turns wrong); Truvian Resolve asks Takar Outcome 6114 first | `PINS` in `scripts/desks.mjs` |
| 6 Dec | **Per-chain supply judged chain by chain** against Takar's own reads of USDC, USDT and PYUSD on seven chains | `lib/supply.mjs` |
| 6 Dec | **Watch list and error budget**: miners caught wrong are asked later or only as a last resort | [desks.html#standing](https://takar-telegraph.vercel.app/desks.html#standing) |
| 6 Dec | **TakarBond2**: anyone may file a bonded claim, endorsed by a verifier; `insured: true` asks only staked miners | `onchain/src/TakarBond2.sol` |
| 6 Dec | Trade Assurance and Gold Rush split into their own repositories, kept in sync every six hours | [takar-trade-assurance](https://github.com/PugarHuda/takar-trade-assurance), [takar-gold-rush](https://github.com/PugarHuda/takar-gold-rush) |
| 7 Dec | **Gold Rush video** (2:05) | [media](https://takar-telegraph.vercel.app/media/takar-gold-rush.mp4) |
| 7 Dec | **Telegraph's Nakamoto coefficient** (1 overall, 1 on 84 of 136 intents) | [network.html](https://takar-telegraph.vercel.app/network.html) |
| 7 Dec | **Disputes** (FCRA-style) and **confidence per figure** (BVAL-style) | `lib/reputation.mjs`, `lib/desks.mjs` |
| 7 Dec | takar-mcp published from GitHub Actions with **npm Trusted Publishing and provenance** | [npm](https://www.npmjs.com/package/takar-mcp) |
| 7 Dec | Fix: Truvian's 6194 was pinned but never asked for supply (the leaderboard leaves out miners not yet scored); now taken from the intent's listing. Its per-chain answers then matched Takar's reads on 15 of 15 chains | `withPins()` in `lib/second.mjs` |
| 7 Dec | Truvian's paid asks to Takar Outcome 6114 verified on the node (three signals, all right) | Truvian section below |
| 7 Dec | takar-mcp 0.8.0: `miner_stakes`, `insured` second opinions, miner status and Nakamoto coefficient | [npm](https://www.npmjs.com/package/takar-mcp) |
| 7 Dec | **Status page**: the miner probed hourly (answered and right), each desk's last run, every job's latest run | [status.html](https://takar-telegraph.vercel.app/status.html) |
| 7 Dec | **Accessibility**: axe WCAG 2 A/AA, 0 violations on every page at desktop and mobile width | `a11y.js` |
| 7 Dec | **Supply-chain security**: OpenSSF Scorecard, CodeQL, Dependabot, a security policy, actions pinned by commit SHA. CodeQL's first run found a DOM XSS through the Gold Rush URL hash, double unescaping and a regex range bug in the sports resolver; all fixed, 0 open alerts | `SECURITY.md`, `.github/workflows/` |
| 7 Dec | **Record badge**: next to the node-score badge (`/api/miner?format=svg`), a miner's EAS record for one intent, right, wrong and status: `/api/reputation?format=svg&intent=…&miner=…` | `badgeText()` in `lib/reputation.mjs` |
| 7 Dec | **Telegraph health, day by day** on network.html, with the audit column back-filled from git history for 3 to 6 Dec (marked as such) | `receipts/health.jsonl` |
| 7 Dec | **TakarBond2 fire drills on Sepolia** (labelled as drills; 6114 has never answered wrong): (1) a wallet that is not a verifier files a bonded claim, a verifier endorses, it pays after the window; (2) the operator contests, Takar's two verifier seats approve, execute is refused ("needs every verifier") and the claim is dropped, its bond going to the operator. Takar cannot slash alone, on chain | [desks.html#bond](https://takar-telegraph.vercel.app/desks.html#bond), `scripts/bond.mjs drill`, `drill2` |
| 7 Dec | **First outside stake**: IMPRINT, another Season II team, staked 5 test USDC behind its AIS miner Quay (6230) in TakarBond, the first outside miner a buyer can be paid from, and the first eligible for `insured: true` vessel requests ([tx](https://sepolia.etherscan.io/tx/0x5fc0b17b32a36227eda2af7a5a5a3d42cd3f1284399c03f54aa7de6e1fe13fdf)) | [desks.html#bond](https://takar-telegraph.vercel.app/desks.html#bond) |
| 7 Dec | Fix: Trade Assurance still asked Cachet, its third sanctions screen, by the YAML id retired on 2 Dec, so that screen had silently dropped out. Now asked by registration id 6209 (a paid check: Bank Rossiya matched, OFAC SDN entry 16681), and 6209 is in the daily miner-id check so it cannot drop out unnoticed again | `scripts/trade-assurance.mjs`, `scripts/check-miner-ids.mjs` |
| 7 Dec | **OpenSSF Scorecard 5.2 → 7.1**: every action pinned by commit SHA; known advisories cut from 22 to 6 (the 6 left come through Anchor and the Solana SDK, have no fix, and are listed in `SECURITY.md` rather than suppressed); private vulnerability reporting switched on, which `SECURITY.md` already promised; fast-check property fuzzing, whose first run found that a miner with no right answers could get a score just below zero (`wilson()`, now clamped) | `lib/fuzz.test.js`, `SECURITY.md` |
| 7 Dec | Fresh Trade Assurance deal (deal 3) went to REVIEW with nothing paid: the ship was 32 km out, one invoice miner gave no usable answer and Praman's service returned 402 from its upstream; Cachet (6209) screened the supplier clear on five dated lists | `receipts/trade-assurance/deal-3-*.json` |
| 7 Dec | **Telegraph health, day by day**: Nakamoto coefficient, the largest operator's share, intents one operator runs a majority of, cross-operator disagreement and the wrong-alone share, one line a day from the desk job | [network.html](https://takar-telegraph.vercel.app/network.html), `receipts/health.jsonl` |
| 7 Dec | Workflows read-only by default, write only on the job that commits (Scorecard 2.9 → 5.2); a per-chain contradiction raises an alert on the feed and webhook; Truvian's verified signals in the Takar Outcome miner entry | `.github/workflows/`, `lib/desks.mjs` |
| 7 Dec | Mobile performance: no layout shift on any page (CLS 0, it was 0.55 on the desks on a slow connection: a late web font and late tables), first paint 1 to 2 s with 4× CPU throttling | `*.html` |
| 8 Dec | **Scorer vs. record** for every miner on the EAS record: TxLens (6121) scored about 1.0 while 0 of 8 of its paid answers held up against the chain; Truvian (6194) last scored 0 (epoch 111) while 15 of 18 held up | [network.html](https://takar-telegraph.vercel.app/network.html#sv-h), `scripts/score-vs-record.mjs` |
| 8 Dec | Audit counts only answers actually bought (an ask refused at our price cap or with no miner found is no longer "wrong"): 54 of 296 | `scripts/desks.mjs` |
| 8 Dec | Miner report no longer blames routing for a 0 unless the node's request counter moves when the miner scores well; near-0 scores now flagged | `lib/minerreport.mjs`, [bounties#225](https://github.com/telegraphprotocol/bounties/issues/225#issuecomment-7507620685) |
| 8 Dec | Desk run goes red when the payer's escrow is under 0.5 USDC (on 7 Dec an empty escrow went unnoticed for 14 hours) | `scripts/escrow-check.mjs` |
| 8 Dec | **Stakers sit on the Trade Assurance panel**: the outside resolver seat is drawn from TakarBond stakers, weighted by stake and seeded by a finalized block hash (first draw: 6230, IMPRINT) | `scripts/bond.mjs draw`, `receipts/bond/panel-draw.json` |
| 8 Dec | CI checks the figures this page states about the code (check counts, rounds, MCP tools); releases carry a source archive with signed SLSA provenance (`gh attestation verify`) | `scripts/check-claims.mjs`, `.github/workflows/release-provenance.yml` |

## In one page

Submitted as three apps: Takar (this repository), and two products split out with their own repositories for separate entries: [takar-trade-assurance](https://github.com/PugarHuda/takar-trade-assurance) and [takar-gold-rush](https://github.com/PugarHuda/takar-gold-rush). Both run from this repository's code; the copies carry their own tests.

**Takar: never act on one answer from Telegraph.** It is the verification layer that tells you when two "independent" miners are really one operator, writes who was right on chain, and lets money move only when that record agrees. Ethereum Sepolia, test USDC.

What it found by doing that: the node lists 2,266 active miners (8 Dec), but they pay out to 111 fee addresses, and one address alone holds 74% of them (76% of 2,189 when first measured). Telegraph's Nakamoto coefficient, the fewest operators that together run more than half the miners, is **1**, and it is 1 on 84 of 136 intents ([network.html](https://takar-telegraph.vercel.app/network.html), `nakamoto()` in `lib/network.mjs`). EVENT_OUTCOME has 39 miners but only 7 operators. Two miners from different operators still disagreed on a third of the outcome questions we compared (13 of 40; 95% interval 20–48%), but on only 1 of 24 price, temperature, gas and sanctions questions (Ethereum gas, which moves every block): the second opinion matters most where the answer is a judgment about an event. When both providers name a source, Takar also checks it: "Did Argentina win the 2022 World Cup?" came back agreed by two operators that both read Wikipedia, which the reply reports as one source relayed twice. A third check flags two operators returning the same precise number (lib/second.mjs fingerprint). Tested on pairs that call the same API at the same moment (receipts/fingerprint-probe.json), it never fired: two CoinGecko wrappers gave ETH 1714.24 and 1713.84, because each caches at its own time. So it is kept as a positive signal only, and the registry endpoint stays the main test. The probe also caught two wrong answers: miner 7311 priced BTC at $70.42 (SOL's price), and miner 7312 answered a Lido TVL question with Uniswap's token. See https://takar-telegraph.vercel.app/network.html.

Watch (3:12, narrated): https://takar-telegraph.vercel.app/media/takar-overview.mp4 · Trade Assurance (4:20): https://takar-telegraph.vercel.app/media/takar-trade-assurance.mp4 · Chain desks (1:37): https://takar-telegraph.vercel.app/media/takar-desks.mp4

**Five minutes, the whole loop:** (1) [desks.html](https://takar-telegraph.vercel.app/desks.html): paid answers next to the chain's own figure: 54 of 296 wrong or unusable on their own by 8 Dec 04:33 UTC, none acted on. 36 of those came in the first 110 (33%); of the 186 judged since the record began routing asks away from miners the chain caught wrong, 18 were (9.7%). (2) Each verdict is an EAS attestation: [`/api/reputation?intent=VALIDATOR_PERFORMANCE_VERIFY_GENERAL`](https://takar-telegraph.vercel.app/api/reputation?intent=VALIDATOR_PERFORMANCE_VERIFY_GENERAL) ranks 6255 first (13 right, 0 wrong) and TxLens 6121 last (0 right, 7 wrong). (3) That ranking orders who `secondOpinion` asks next, so 6121 is asked last. (4) Check your own validators: `curl "https://takar-telegraph.vercel.app/api/validators?ids=1,2,3"`, or in an agent `npx -y takar-mcp` → `chain_desk`.

Also: `&halfLife=7` on `/api/reputation` weighs recent verdicts more (a verdict 7 days old counts half), so a miner that improved is not held to its old record. `scripts/check-miner-ids.mjs` runs before every CI desk run and fails if a miner Takar asks by id is no longer listed (the node retired every YAML id on 2 Dec; Takar moved to registration ids the next day). New desk alerts go to the Atom feed and, if `TAKAR_ALERT_WEBHOOK` is set, to a Discord or Slack webhook. A miner badge for any README: `https://takar-telegraph.vercel.app/api/miner?id=6114&format=svg`. Supplier identity has a second source: GLEIF's LEI register (exact legal name, active, issued), and two sources naming different LEIs is a mismatch. `&weighted=1` on `/api/reputation` weighs each attester by how often it agreed with the others on signals both judged. The settlement desk prices size on Uniswap v3 and Curve tricrypto and keeps the best venue per size (on 3 Dec, 1,000 ETH bought about 1.55M USDC on Uniswap and about 0.68M on Curve).

**Renumbering, caught and re-tested (3 Dec):** the node retired every YAML miner id on 2 Dec. Takar moved to registration ids (its own miner is now 6114) and bought one answer from each miner it asks by id (`scripts/qa-trade-miners.mjs`, entries with `"unit":"qa"` in `receipts/ledger.jsonl`). Two had broken without a sign on the leaderboard: ChainSight (6204) returned `404 Not Found` for invoice reconciliation, and PREFLIGHT (6255) answered `reconciled: false` with `discrepancy: 0` on matching totals ([signal](https://devnode.telegraphprotocol.com/engine/v1/signal/0x511e3b688ed4372a066e890e58583fdb27285976694bd16d34523a7a881aceec)). Neither is used for invoices now.

**A conflict we disclose:** the invoice pair is now TradeWire (4491) and Praman Desk (6314), and Praman also holds one of the three panel seats. What limits it: two invoice miners that disagree send the deal to REVIEW; a payment then needs Takar to propose it with its reason in the open and a second seat to back it (panel of three, threshold 2), with Takar's own second key stepping aside. Praman's seat cannot release a payment by itself, and its miner is one of the two answers that disagreed, not a verdict. When the two agree, a release still needs both AIS miners, the port's own record and the sanctions screens to agree as well. `TAKAR_INVOICE_MINERS` swaps the pair without a code change.

| Proof | Try it in one step | What to look for |
|---|---|---|
| Trade Assurance with another team's seat: hold, review, dispute, split | https://takar-telegraph.vercel.app/trade.html | Built at Telegraph's request as an Alibaba Trade Assurance-style showcase, with Praman Desk. A real ferry (MEGASTAR, Tallinn → Helsinki) read by two AIS miners on different operators; arrival never pays on its own, goods acceptance does. **HOLD**: deal 2 on TakarSettle4, 27 Nov, ship 61 km out, invoice and supplier checks pass, nothing paid. **REVIEW → panel → paid**: deal 1, the invoice pair kept disagreeing, Takar proposed PAY with its reason in the open, its own second key stepped aside, Praman's seat backed it ([0x976d…f13](https://sepolia.etherscan.io/tx/0x976d78bb84e2f9ff131ae137646f3faa2640a81b7b77c7829feb222f1eb27f13)), settled ([0x82aa…dd32](https://sepolia.etherscan.io/tx/0x82aa307640a7f0d7e1f7bd64aec1771332e3cfea0cf03a7f0a958fb1b9e3dd32)). **Dispute → split**: deal 0 on [TakarSettle5](https://sepolia.etherscan.io/address/0xa6D0482cBF29FE43fB644F33f7a020766AF4A42B) (Sourcify verified), 1,000 invoiced, 960 accepted, shortfall USD 496 agreed by two reconcile miners and Praman; the supplier disputed, so the contract required all three resolvers; settled 0.96 / 0.04 and the supplier's 0.5 bond went to the buyer ([0x7887…a6c5](https://sepolia.etherscan.io/tx/0x78876aca83f2827a587d7dadafe1248fefa0839c3eb84b5aa9e39626f8d3a6c5)). Since 27 Nov each round also reads the **port's own record** (Portnet arrival and departure times via Fintraffic Digitraffic, declared by the ship's agent and the port): two AIS relays are one broadcast from the ship, so AIS alone, spoofed or not, can no longer pay. It resolves the supplier with Sadiq's identity miner 731005 (legal name and LEI; it gates payment when the terms carry `requireLei`), sends a delivery later than the terms' `deliverBy` to the panel, checks the buyer's signed goods-received note and the supplier's signed invoice (EIP-712, bound to the deal; `sign --doc grn|invoice`) against the deal's parties on chain, and a GitHub Actions keeper (`scripts/keeper.mjs`, `.github/workflows/keeper.yml`) finalizes due deals, because finalize is permissionless. **Buyer-side timing (TakarSettle6, [0x7898…8013](https://sepolia.etherscan.io/address/0x789844606ca3c8693E2cEbf2e1B065314F1E8013), Sourcify exact match):** once the panel records arrival, the buyer has a window to confirm (deal 1: confirmed, supplier paid at once) or object (whole panel); if it stays silent, anyone, including the keeper, releases the payment, like Alibaba's automatic confirmation (deal 0, waiting for MEGASTAR). **Also paid on Solana, without custody:** an Anchor program on devnet ([takar_escrow 9TB4…zD9k](https://explorer.solana.com/address/9TB4j4rce2Tk2PZy8XVajaZxAsqxCW3hJKqPhroSzD9k?cluster=devnet), `solana/programs/takar_escrow`) holds the buyer's SPL test-USDC in a program-owned vault; a settlement pays only the deal's supplier and buyer, only in amounts that add up, only with 2 of 3 attestor signatures, and names the Sepolia transaction it mirrors (case 2 paid 0.96 / 0.04 there too). `node solana/escrow.mjs check` shows the program refusing one attestor, sums that don't add up, and a non-attestor signer. The decision stays with the panel on Sepolia. **With another team, on our own order:** Countersign (Anthony) ran its check on our PO-7781 packet and sent a signed HOLD memo; Takar verified its digest and pinned signer and ran it into deal 2's evidence round (`receipts/countersign/commodities-2026-11-28-68f708ed.json`). On 3 Dec Countersign checked the Finlandia packet (signatures, Portnet arrival, receipt after arrival) and held on the illustrative booking and trailer ids; at its suggestion a memo now counts only for the deal it names by chain, contract and deal id, since PO-7781 sits in two deals (`receipts/countersign/verify-finlandia-v6-2.json`). Countersign also caught that our goods-received note had been signed before delivery, so receipts are now `GoodsReceiptV2`: the buyer signs the port call that delivered and when it received the goods, and Takar refuses a receipt that predates the port's own arrival time or names another call. On 29 Nov a Finlandia order (TakarSettle6 deal 2) arrived at Helsinki West Harbour: both AIS relays (one broadcast, same `observed_at`) plus Portnet call 3403830 recorded arrival on chain, and its receipt is signed against that call. **Check it without trusting us:** each deal has a case file (`receipts/trade-assurance/case-v4-1.md`, `case-v5-0.md`, `case-v4-2.md`, from `node scripts/case-file.mjs --signals`) in which every evidence round is re-decided from the answers it stored with the same rules: all 14 rounds re-decide to what was recorded and acted on, and all 87 of their Telegraph signals are on the node with each hash recomputed from its payload (keccak256 of canonical JSON; the node commits to the payload but does not sign, so this proves integrity, not authorship). `npm test` re-checks the replay offline. Rules: `lib/trade.mjs` (94 checks + the replay); runner: `scripts/trade-assurance.mjs`; every round's evidence in `receipts/trade-assurance/` |
| Agents verify before they act (use cases #19/#20, OpenClaw & Hermes) | [integrations/](https://github.com/PugarHuda/takar/tree/main/integrations): Hermes `mcp_servers` config, mcporter config for OpenClaw, a `takar-verify` skill, also published on ClawHub ([clawhub.ai/PugarHuda/takar-verify](https://clawhub.ai/PugarHuda/takar-verify)); `node scripts/agent-verify-demo.mjs` | A run of the skill's policy over the MCP server: Bank Rossiya blocked, Siemens paid, the 2022 World Cup settled, and the Fed's 18 Sep 2024 cut **held** because miner 4433 answered "no" with no source while Takar Outcome answered "yes" from FRED (`receipts/agent-verify/`) |
| Chain desks: validators, stablecoin treasury, cross-chain settlement (use cases #47, #51, #54) | https://takar-telegraph.vercel.app/desks.html; `node --env-file=.env scripts/desks.mjs validators\|stablecoins\|settlements` | Every figure from two miners on different operators **and** read by Takar from the chain itself (beacon API, ERC-20 contracts, Uniswap v3 QuoterV2, Sepolia `Settled` events, Solana token movements). **#47:** attestation rewards per finalized epoch: 33 of 1,023 active validators missed (26 offline, 7 slow head votes), the shortfall priced at Takar's own Uniswap quote and grouped by withdrawal address; ChainSight (6204) answered 32 ETH for validator 206, which the beacon chain shows at 314 ETH (consolidated), while 6255 matched. **#51:** USDC / USDT / PYUSD supply read from the contracts, reserves, peg and exit depth → HOLD / WATCH / REDUCE on an illustrative $25M book; reserve miners answer the same figure in whole and micro-units (normalised before comparing), "all chains" supply questions came back with the Ethereum figure, and tsup-circle (4126) answered USDT with USDC's number. **#54:** 1 ETH → USDC routes ranked against Takar's own quotes, pool depth miners within 0.6% of the chain, and all 7 Sepolia ↔ Solana settlements reconciled: 5 complete, 2 incomplete (MEGASTAR order still on hold), 0 inconsistent. **With and without Takar:** of 109 paid answers judged against the chain by 17:30 UTC on 3 Dec (the page shows the current count), 41 (38%) were wrong or unusable on their own and Takar used none of them (`node scripts/desks.mjs audit` → `receipts/desks/with-without.json`); the errors are reported upstream as telegraphprotocol/bounties #252–#255. Runs without us: `.github/workflows/desks.yml`, scheduled hourly (validators) and every 6 h (stablecoins, settlements) with a dedicated testnet wallet and its own escrow (from 04:30 to 06:10 UTC on 8 Dec the desks paid from Takar's agent wallet, while the desk wallet's top-up waited on the node's next ledger root); GitHub runs schedules best-effort (our keeper, scheduled twice an hour, has run about once a day), so each snapshot on the page carries its own run time. Desk verdicts are also written to the open EAS record (106 attestations, 3 Dec), which orders the miners asked next: TxLens (6121), caught answering in ETH, now ranks last for validator checks. **Try it on your own validators:** the desks page has a form, `GET /api/validators?ids=206,1000` returns the same incident rules live from the beacon chain (free, no wallet), and the MCP tool `chain_desk` takes `desk: "validators"` and `ids`. #54 also prices size: the same swap at 1 to 1,000 ETH through both pools (QuoterV2), since a 1 ETH route says little about a treasury order. Takar is ERC-8004 agent **#11518** on Ethereum Sepolia (Identity Registry `0x8004A818…BD9e`, [tx](https://sepolia.etherscan.io/tx/0x65eb081a5ae48f1a62f597bdbeab9dfd78d39296a823317a7d399d452f203a89)); its registration file, https://takar-telegraph.vercel.app/agent.json, lists the second-opinion, reputation, validator and MCP endpoints. Alerts as an Atom feed (`receipts/desks/alerts.xml`: a stablecoin action that moved, a paid answer that contradicted the chain, a settlement gone inconsistent). Rules: `lib/desks.mjs` (42 offline checks); receipts: `receipts/desks/` |
| A second opinion for any intent, every call on EAS | `curl -X POST https://takar-telegraph.vercel.app/api/second-opinion -H 'content-type: application/json' -d '{"intent":"SANCTIONS_SCREENING_MATCH_GENERAL","params":{"name":"Bank Rossiya"},"fields":["matched"]}'` | `agree`, two miners of different operators, two Telegraph signals, an EAS `record`; then `/api/feed` counts it |
| Escrow that needs two resolvers and makes a wrong dispute cost | https://takar-telegraph.vercel.app/#settle-h | v3: the payer disputed a correct payment and its bond went to the supplier; v4 with a panel of three (threshold 2): after both parties disputed, all three resolvers had to sign, each after its own check (22 Nov, deal 0 on [0xA8EC…2e82](https://sepolia.etherscan.io/address/0xA8EC319EE7DA4cDA9B45723E167219B492E92e82)). Since 22 Nov 21:30 WIB the third seat belongs to another team: [0x3102…4248](https://sepolia.etherscan.io/address/0x310275e6D66818E068245326bB9e398822304248) has Praman Desk's address as resolver 3, chosen by them, and their runner seconds escalated disputes after its own OFAC screen . Deal 0 (Siemens AG, both parties disputed, so all three seats were required) settled 3 of 3 on 22 Nov: Praman Desk's seat seconded in [0xba98…1f75](https://sepolia.etherscan.io/tx/0xba98c51a20860d7019c8331138298fe319b6693002b51a88fc7a606de6891f75) after its own OFAC SDN screen came back clear, and the deal was finalized in [0xcc81…0d66](https://sepolia.etherscan.io/tx/0xcc812ac0c9ecd1c2c3eaa7b0bf75bae99e9f9b254337c2b54d34230170d09d66). Contracts verified on Sourcify. Next to UMA and Kleros: [docs/SETTLEMENT.md](docs/SETTLEMENT.md) |
| Gold Rush dossiers for Telegraph's own Gold Rush | https://takar-telegraph.vercel.app/goldrush.html | Mount Morgan: 250 t vs 294 t explained by dump retreatment (offered, not applied); 24 leases past expiry yet "Granted"; an active native title claim the lease category does not show |
| Who really runs the miners, and how often they disagree | https://takar-telegraph.vercel.app/network.html (API `/api/network?view=operators|disagreement|signal`) | 2,189 miners on 86 fee addresses; disagreement rate per intent from our EAS feed; paste a signal hash and see it on the node, in our ledger, and inside an EAS-anchored Merkle root recomputed from the file |
| Known-answer test of the top outcome miners | `receipts/trap-2026-11-22.json`, `node --env-file=.env scripts/trap-run.mjs` | 6 settled markets put to the top-ranked miners and ours: 3 miners 6/6, one top-4 miner failed every ask ("Failed to get events endpoint"); results attested on the reputation schema |
| A harder known-answer test | `receipts/trap-hard-2026-11-22.json`, picked by `scripts/trap-pick.mjs` without consulting Takar | 12 Manifold markets that closed after 1 Sep 2025 (elections, the Fed, crypto, football, SpaceX, hurricanes), balanced yes and no, put to the 4 top-ranked outcome miners and ours. PREFLIGHT 12 right; Takar Outcome 9 right, 0 wrong, 3 declined; TxLens 4 right, 2 wrong, 6 declined; two miners unreadable on 11 of 12. All 60 answers attested on the reputation schema |
| Evaluation material where a pool was one contributor short | `evaluator/data/game-result.jsonl`, `evaluator/data/sports-score.jsonl`, `node evaluator/sports-pairs.mjs`; pool status: `https://anjoman.ai/api/evalpool/status?intent_id=GAME_RESULT_GENERAL` | GAME_RESULT and SPORTS_SCORE each had 2 of the 3 contributors they need; 85 pairs to each (170 admitted, 0 refused) from games ESPN and openfootball agree on, each worse answer with one error visible from the question and answer alone; both pools now have 3. Also LOAN_INTEREST_RATE_QUOTE (2 of 3): 120 pairs from FRED rates (Freddie Mac PMMS, bank prime), 115 admitted (`evaluator/rate-pairs.mjs`); STORM_ALERT (2 of 3): 125 pairs from the NWS VTEC record via the IEM archive, 105 admitted (`evaluator/storm-pairs.mjs`); on 23 Nov a second STORM_ALERT set outside the US, 222 pairs from GDACS (the UN and European Commission disaster alert system) over 188 tropical cyclones and 57 countries, Red, Orange and Green alerts mapped to SEVERE, HIGH and MODERATE (`evaluator/storm-global-pairs.mjs`): 222 stored, 0 refused, but the pool then held 201 rows in quarantine as "rate_limited", so most of it waits for a later epoch, if it is admitted at all; URL_SAFE (2 of 3): 120 pairs from two phishing lists and the Tranco top list, 119 admitted (`evaluator/url-pairs.mjs`). Five pools taken to their third contributor in one day, 509 admitted rows. On 3 Dec, VALIDATOR_PERFORMANCE_VERIFY_GENERAL (239 rows from 6 contributors, none on consolidated validators): 148 pairs from one finalized beacon state, pinned by its state root, 108 of them consolidated validators above 32 ETH whose worse answer is the pre-Pectra 32 ETH default or the figure in ETH where gwei is asked, the two errors Takar's validator desk caught paid miners making; 42 admitted, 106 refused as near-duplicates of each other; a second set of 80, each prompt built from its own validator's record (withdrawal address, activation epoch) and from indices 6,001–60,000, had 42 admitted: 84 rows in use (`evaluator/validator-pairs.mjs`, `--set 2`). Plus INVOICE_LEDGER_RECONCILE (14 rows in use): 108 pairs computed from the figures in each question and rechecked by a separate parser, 0 refused (`evaluator/invoice-pairs.mjs`) |
| Against a frontier model | `receipts/frontier-compare.json`, `node --env-file=.env scripts/frontier-compare.mjs` | 67 settled questions (prices, Fed decisions, recessions, 2024-25 match results), bare question, no tools, "unknown" allowed. Claude Opus 5.5: 57 right, 4 wrong (two were match results it stated at 0.8 and 0.62 confidence). Takar Outcome: 57 right, 1 wrong, and every answer names the official series or scoreboard row it came from. A cheap model (Haiku 5.5) gets 17 right; GPT-4o-mini, asked the same 67 on 23 Nov, said "unknown" to 66, because the events postdate what it was trained on. The difference is not knowing more; it is being wrong less and showing where the answer came from |
| Honest numbers | `receipts/scorecard-contested-2.json` | 37 contested markets, Brier 0.121 (0.076–0.176); our miner 15 right, 0 wrong |
| For miner operators | `GET /api/miner?id=takar-outcome` | per-epoch scores, silent zeros flagged, routing check from the node's request counter |
| Used by another team | `GET /api/reputation?intent=MINING_INTELLIGENCE_GENERAL&attester=0x98021b20Efdb7ae2C57366010a6E0fDE207b4466` | Praman Desk attested to our open schema with its own wallet ([EAS 0x33d85bed…](https://sepolia.easscan.org/attestation/view/0x33d85bed90eb3164c5124a7c26ca79be386003205265044d1425cea9b714e115)) and built its Gold Rush arbitrator on our dossier JSON; our dossiers call it back and it patched its scopes after our finding |
| Merged into another team's app | https://github.com/nftkingiii/gainsay/pull/2 | Gainsay (NFT KING, a prediction-market checker) merged our PR on 22 Nov after running its own suite (28/28): its NFL and Champions League proposals now ask Takar Outcome (miner 20261117) for evidence instead of returning "no independent source", and stay flagged single-source until a second provider exists |
| What it costs | [docs/ECONOMICS.md](docs/ECONOMICS.md) | from our own ledger: a second opinion $0.017 (1.68 paid asks), a public dossier $0.03–0.04 in about 40 s, a deep one at most $0.17; a third opinion is bought only when two disagree, capped in code |
| Mainnet | [docs/MAINNET.md](docs/MAINNET.md) | Telegraph plans mainnet for December or January. The paid path reads node, chain, RPC, USDC and escrow from the environment; what has to be redone (our miner registration, the settlement contracts, the EAS schema) is listed, with what a check would cost a paying user |
| The miner answers from data, not a model, where it can | [docs/RESOLVERS.md](docs/RESOLVERS.md) | one card per source: prices and Fed decisions from FRED (37/37 and 8/8 on unseen markets), dated games from ESPN (100/100 against openfootball), Wikipedia with a checked quote; every round, including the bad ones, in `receipts/` |

### How this differs from checking with several miners

Several Season II entries ask more than one miner. The difference is in what counts as independent, what is kept, and what the answer can move.

| | Majority vote over N miners | Takar |
|---|---|---|
| Independence | N miners, wherever they come from | Different fee addresses; a pair from one operator is one opinion, and an unknown operator is not counted |
| Disagreement | Outvoted | Reported field by field, never averaged; a third opinion only when asked and within a stated spend cap |
| Memory | None, or a private log | Every comparison on EAS, plus an open schema of who was right that other teams attest to (Praman has) |
| Money | Not involved | Escrow pays only when the evidence agrees; two resolvers, a bond on disputes, a panel of three on escalation |
| The provider side | Not tested | Our own miner answers from official series by code, measured on unseen markets, and known-answer tests of the top miners go on chain |

Offline: `npm ci && npm test` (803 checks plus 3 fuzzed properties; `npm run coverage`: 90.4% of lines, 80.8% of branches, 90.5% of functions in lib/, lowest in the network and payment layers telegraph.mjs and x402.mjs, which the paid ledger exercises instead), `cd onchain && forge test` (25). Everything below is detail.

---

Takar is entered in Telegraph Hackathon Season II, in all three tracks, from one repo. Everything runs on Ethereum Sepolia testnet with test USDC.

| Part | Track | Mission or Intent |
|---|---|---|
| Fleet | Apps & Agents | Mission 11, Autonomous Systems |
| Forecast scorecard | Apps & Agents | Mission 13, Asset Management |
| Country note priced per fact | Apps & Agents | Mission 05, Conflict Intelligence |
| Takar Settle, conditional escrow | Apps & Agents | Mission 14, Web3 & DeFi |
| Takar Settle, drought cover | Apps & Agents | Mission 06, Resources & Agriculture |
| Gold Rush dossiers (the lead use) | Apps & Agents | Mission 06, Resources & Agriculture (gold mines) |
| Takar Outcome miner | Miners / Providers | EVENT_OUTCOME_RESOLUTION_GENERAL |
| Takar Outcome evaluator | Evaluators | EVENT_OUTCOME_RESOLUTION family (Hybrid). Rejected by the network; kept as a documented negative result |

Site: https://takar-telegraph.vercel.app. MCP: `npx -y takar-mcp`. CI: `.github/workflows/test.yml`.

## The second-opinion layer (what every app here runs on, and what other teams can use)

Every team on Telegraph ends up writing its own cross-check:
- Gold Rush's niche questions get routed to a general miner;
- Ballast's ERCOT question got NYISO answers;
- a top-ranked FX miner returned 1.0.

Takar offers that check once, for any intent and any app:

| Piece | Where | What it does |
|---|---|---|
| Second opinion | `POST https://takar-telegraph.vercel.app/api/second-opinion {intent, params}` | Asks two different miners, from different operators, directly by id, and compares their answers field by field (nested fields too; tolerance by what the field measures: prices 0.5%, temperatures 1°C, wind 10%): agree, disagree or insufficient, plus the numeric `spread`. An "unresolved" answer is an abstention and brings in the next miner. With `escalate: true` a third miner is paid only when the first two differ beyond the tolerance (the deviation-threshold idea behind Chainlink's feeds: pay for more answers only when the answers move apart), and `maxUsd` caps the call. It never averages. |
| Open record of who was right | [EAS schema on Sepolia](https://sepolia.easscan.org/schema/view/0x351bc4ecf778660c8de0d42eb111e758469e1fe5ffc1b993899e399c9c056741), `GET /api/reputation?intent=` | Every check Takar bought is an attestation: miner, Telegraph signal, verdict against an independent truth. 74 so far. Anyone can attest with their own wallet [on easscan](https://sepolia.easscan.org/attestation/attestWithSchema/0x351bc4ecf778660c8de0d42eb111e758469e1fe5ffc1b993899e399c9c056741); paid asks are ordered only by trusted attesters. |
| Public record of every call | [feed schema](https://sepolia.easscan.org/schema/view/0xe0bad453487eee9668996b592e5cc85d5945dd5e07125f20feec4cf65b224513), `GET /api/feed` | Each second opinion is an EAS attestation as it happens: intent, both miners and signals, verdict, the fields that differed, the caller's self-declared `client`. Usage and disagreements are counted from the chain, not our logs. |
| For miner operators | `GET /api/miner?id=<id or slug>` (`&format=svg` for a README badge) | Why a miner scored what it scored: per-epoch scores and failure reasons, spot checks, status, its paid record, and a flag on every 0 that came with no reason (bounties#225). |
| Drop-in for agents (no limit if you pay) | `npx -y takar-mcp` with `TAKAR_PAYER_KEY` set runs the same rules locally on your own Telegraph escrow (takar-mcp 0.8.0 on npm). Otherwise [`openapi.json`](https://takar-telegraph.vercel.app/openapi.json), `npx -y takar-mcp` (twelve tools, among them `second_opinion`, `chain_desk`, `trade_case`, `verify_countersign`, `miner_reputation`), and a [Minds Bazaar Skill](https://hellominds.ai) ("Takar Second Opinion") | An HTTP tool for Minds and any agent framework. |
| Meta-miner | Takar Outcome (6114, YAML id 20261117 until the node retired those on 2 Dec) | When its own sources cannot settle a past event, it answers only if two other miners agree. It never asks itself. |

Watch it (1:38): [takar-telegraph.vercel.app/videos.html](https://takar-telegraph.vercel.app/videos.html). Try it: the board's "A second opinion for any Telegraph intent" box, or

```
curl -X POST https://takar-telegraph.vercel.app/api/second-opinion -H 'content-type: application/json'   -d '{"intent":"EVENT_OUTCOME_RESOLUTION_GENERAL","params":{"event":"Did France win the 2022 FIFA World Cup?"}}'
```

## Check it in five minutes, with no wallet

1. `npm install && npm test` runs 803 offline checks: the payment signers (exact and escrow), the fleet, the outcome resolver, the scorecard, Settle, Trade Assurance and the Mission 05 note. `cd onchain && forge install foundry-rs/forge-std --no-git && forge test` runs the 42 contract tests. No network, no funds.
2. On the site, press **Verify the signature in this browser** under the scorecard. It checks the Ed25519 signature against the key pinned in the page, with WebCrypto.
3. On the site, use **Ask the outcome miner yourself**. It calls the miner's own endpoint, with no wallet.
4. Open `receipts/ledger.jsonl` and pick a line with `"status":"paid"`.
   - With a `settlementTx` (exact payment, before 20 Nov): open it on https://sepolia.etherscan.io.
   - With `"rail":"escrow"` (from 20 Nov): the ask is billed to the escrow balance at the next ledger root, with no per-ask transaction. See `https://devnode.telegraphprotocol.com/v1/ledger/account/0x39d2bae5eaeda9283535ddc98f1991c81ed5cd7e`.
5. Fetch `https://devnode.telegraphprotocol.com/engine/v1/signal/<signalHash>` for the same line. It shows what was asked and what the miner returned.

## With and without Telegraph's second opinion

Every app here buys **more than one** answer before it acts. The same runs, read with only the first answer, would have acted wrongly:

| App | With one answer | With the second check | Receipt |
|---|---|---|---|
| Settle, M06 | Bandung, 10–12 Nov, 30 mm trigger: Telegraph recorded 9 mm, so the cover **pays** | NASA POWER recorded 40.2 mm: the sources disagree, the cover **holds** | `receipts/settlements.jsonl`, deal 2 on v2 |
| Fleet, M11 | Makassar and Palangka Raya: PREFLIGHT says LOW risk (gusts 22.7 and 16.9 km/h), so the drones **fly** | No second usable STORM_ALERT miner exists for Indonesia (37004 answers with *space* weather, Tempest misses fields), so both **hold** | `receipts/decisions.jsonl`, run 2026-11-21T02:34 |
| Note, M05 | "Pakistan shot down Indian Rafale jets": FACT_CHECK says true, so it is **confirmed** | TxLens says no, so the claim is **disputed** and stays out of the escalation tally | `receipts/brief-india-pakistan-2025.json`, c4 |
| Scorecard, M13 | Asking only the routed miner: TxLens answered 15 of 28 markets and got 7 wrong | Asked of two miners and held against each market's own resolution, so the wrong answers are **contradicted** and left out of the score | `receipts/scorecard.json`, `summary.miners` |

## Mission 11: the fleet

| Step | How |
|---|---|
| Run | `npm run fund && npm run fleet` (about $0.10 of test USDC). Prints GO, HOLD or ABORT per unit, with receipts. |
| New input | Edit `fleet.json`: change a unit's `location`, `limits` or `budgetUsd`. |
| Check | `receipts/decisions.jsonl`: the purchases behind each decision, the answers it rejected (`unusableMiners`), the station reading and the reasons. |
| Inspect | the `ledger.jsonl` lines a decision's `receipts` name, then their signal. |
| Break | Set a rover's `budgetUsd` to `0.01`: it must HOLD, "budget exhausted". Set a drone's `maxGustKmh` below the station wind: it must HOLD. |
| Score afterwards | `node scripts/fleet-outcomes.mjs` → `receipts/fleet-outcomes.json`: each drone window against what the nearest airport's METAR reported during the task. Makassar (WAAA), 8 windows to 22 Nov: bad weather (gust over the limit or a thunderstorm) in 6. Takar held in 3 of them and flew in 3; a one-answer unit would have flown in 5. On 21 Nov, a window where Takar held and the one-answer unit would have flown, the airport reported a 46 km/h gust against a 30 km/h limit, plus a thunderstorm. The 3 flights into thunderstorms are Takar's misses: the storm miners said LOW and the station check read only wind. Since 23 Nov a thunderstorm in the station report holds the drone too (lib/fleet.mjs, 3 checks). Palangka Raya has no METAR station in range, so it is not scored |

The rules, in order:
- **A drone needs two different STORM_ALERT miners that agree**: on whether the risk level can fly, and on which side of the gust limit they are. It acts on the worst of each field (highest risk, highest gust; a missing gust fails closed).
- **An answer about another place or country is unusable** (bounties#211), and the unit re-buys from the next-ranked miner.
- **The nearest METAR station must not contradict the answer.** With no station in range, an Open-Meteo model reading is used, labelled as a model. It can hold the unit but never confirms a GO.

## Mission 13: the forecast scorecard

For each resolved prediction market, Takar reads the crowd's probability 7 days before close from Manifold's public bet history. It then buys the outcome through Telegraph from **two miners**: Takar Outcome by id, and the ranked route. Each answer is held against the market's own resolution.

| Step | How |
|---|---|
| Run | `npm run fund && npm run scorecard` (up to three $0.01 asks per market plus one FACT_CHECK, from escrow). Writes the signed `receipts/scorecard.json`. |
| New input | `npm run scorecard -- --days 30 --per-topic 3 --out receipts/scorecard-30d.json`. Topics are `TOPICS` in `scripts/scorecard-run.mjs`. |
| Check | `summary`: 28 markets, 20 scored, 6 contradicted, 1 split, Brier 0.0085, Brier skill 0.966, log loss 0.064 (a coin flip scores 0.693), plus calibration bins. `summary.miners` grades the miners on the same receipts: PREFLIGHT 13 of 13 right, TxLens 8 right and 7 wrong, Takar Outcome 1 right and 27 `unresolved`. `summary.sample` says what that Brier is worth: 16 of the 20 were near-certain (under 10% or over 90%), so it mostly measures easy markets (bootstrap 95% interval 0.002–0.019; always forecasting the base rate would score 0.0475). |
| Harder test | `npm run scorecard -- --contested --per-topic 8 --out receipts/scorecard-contested.json` skips, before paying, every market the crowd had already called. Signed result (`receipts/scorecard-contested-2.json`): 37 contested markets scored, Brier **0.121** (95% interval 0.076–0.176), skill 0.52 against a coin flip, against 0.248 for always forecasting the base rate. 15 rest on two miners. The same run grades our own miner after the meta-miner fix: Takar Outcome 15 right, 0 wrong, 23 unresolved (it was 1 right before). |
| Inspect | each row's `verification.attempts[].signal`. |
| Break | A miner that contradicts the market is reported, not scored. Two miners that disagree make the row `split`. No yes or no gives `unverified`. All three are tested in `lib/scorecard.test.mjs`. |

Our own miner is honest but narrow here. On Manifold's vaguer questions ("Will Google be in a winning position in the AI war?") Wikipedia settles nothing, so it answers `unresolved` and does not guess.

## Mission 05: a country note priced per fact

Three notes, framed the way the mission's build note asks: what can be proved about each claim and how firmly, with its cost and proof, never a verdict on a live event.
- India and Pakistan, April to June 2025 (`briefs/india-pakistan-2025.json`), for a desk with South Asia exposure.
- Israel and Iran, June 2025 (`briefs/israel-iran-2025.json`, added 22 Nov), for an oil and shipping desk: the planted false claim ("Iran closed the Strait of Hormuz"; its parliament backed a closure that never happened) came back **contradicted by all three checks**; the ceasefire and the Al Udeid strike were **confirmed**; the Israeli and US strikes, which Wikipedia documents, came back **disputed** because the FACT_CHECK miner (LiveCert, 4433) answered "False" against two outcome miners. The note keeps them out of the tally rather than overruling a source. $0.18 in test USDC, $0.06 per settled claim.
- Thailand and Cambodia, July 2025 (`briefs/thailand-cambodia-2025.json`, added 23 Nov), for a cross-border trade and travel-insurance desk. The weakest result of the three, kept as it came: **nothing was confirmed**. Our outcome miner answered yes to the border clashes, the F-16 strikes and the court suspending Thailand's prime minister, and no to the planted false claim ("Thailand declared war"; it declared martial law in border districts). But the ranked route sent the second ask back to our own miner, which counts as one source, and the FACT_CHECK miner disagreed with two claims that are on the record. A desk would get "single source" or "disputed" on every line, which is the honest answer when the network has one working outcome source for a region. Cost /usr/bin/bash.18.

Each note is written as claims.
- **Observations** (a period that has ended) are bought from three checks: Takar Outcome by id, the ranked EVENT_OUTCOME route, and FACT_CHECK.
- **Forecasts** are listed and not bought.

The checks are never averaged:
- **confirmed** or **contradicted** needs two agreeing checks and none against;
- a lone answer is **single-source**;
- yes and no together is **disputed**;
- no yes or no is **unsupported**.

The escalation tally counts confirmed claims only.

| Step | How |
|---|---|
| Run | `npm run brief -- briefs/india-pakistan-2025.json` ($0.03 per observation). `--rescore` re-applies the rules to the checks already bought, with no new asks. |
| New input | write a brief JSON with your own claims (`id`, `kind`, `claim`, `question`) |
| Check | `receipts/brief-india-pakistan-2025.json` (signed). Result: 2 confirmed, 1 contradicted, 1 disputed, 1 single-source, 1 unsupported, 2 forecasts. $0.18 total. |
| Break | c6 is fabricated on purpose ("exchanged nuclear strikes"): contradicted by TxLens and FACT_CHECK. c4 is contested: disputed. |

## Verified and watched

- All three settlement contracts (v2 `0xcb35…7187`, v3 `0xf977…502b`, v4 `0x2A61…2aBd`) are source-verified on Sourcify (exact match).
- `scripts/smoke.mjs` checks the live site's free endpoints every night (`.github/workflows/smoke.yml`); `.github/workflows/served.yml` snapshots the node's request counter every two hours.
- `scripts/anchor.mjs` puts the ledger's Merkle root and every dossier hash on EAS, every day from CI (`.github/workflows/anchor.yml`, a dedicated anchor wallet `0xf3ee…7bE5`); `--verify <count> <root>` recomputes a published root from the file.

## Mission 06: Gold Rush dossiers (gold mines are one of the mission's named buyers; built for Telegraph's Gold Rush app)

Ahmed asked the Gold Rush contributors for the verification side: show both figures, check whether they mean different periods, trace every finding to its record, and export a dossier. [goldrush.html](https://takar-telegraph.vercel.app/goldrush.html) does that from the two Gold Rush miners (goldrush-qld-history and OathCast, asked by registration ids 6147 and 6131 since the node retired the YAML ids on 2 Dec), asked by id and paid through Telegraph.

| Check | What it found |
|---|---|
| Sum check | Mount Morgan: the survey's dated rows add up to its own site total (294.1 t). |
| Same-period conflict | Queensland Government 250 t vs survey 294 t for 1882–1990 (15% apart). Candidate explanation, offered and not applied: the survey includes 56 t from dump retreatment (1983–1990); without it, 238 t. |
| Different periods | Wikipedia's 262 t (to 1981) is "close" to 250 t, not "agree"; Brilliant Lode's 22,843 oz (Brilliant Deeps, 1908–1916) and 51,483 kg (site, to 1917) are different workings. |
| Size band | Each total against OathCast's live MINOCC band (Mount Morgan over 150 t, Brilliant Lode 50–150 t, Mount Leyshon 50–150 t): all inside. |
| Closures | Mount Morgan closed in 1927 (fire, not geological), 1981 (end of the ore body, one source) and 1990 (no reason quoted). A closure with no quoted reason becomes an open question, never "exhausted". |
| Receipts | Each structured figure is checked against the answer bought through Telegraph; the miner's rank sits next to the evidence. |

Nine mines so far, each as a page, PDF, Markdown and signed JSON; any other recorded mine is built live from the form (one to two minutes, unsigned; a district name lists its sites). Also: **tenure today** from the Queensland register (Mount Morgan: 24 leases held by Heritage Minerals, all past their expiry date yet "Granted", which the dossier flags as a pending renewal, not free ground), native title category per authority, gold then and now in real terms (US CPI), and a warning when a name matched a small working in a crowded field (Ravenswood). Any mine: `GET /api/dossier?mine=…` (`&format=md` downloads). Tested on a site we had not looked at (Golden Plateau). Rules in `lib/dossier.mjs`, 21 offline checks; `npm run`-free: `node --env-file=.env scripts/dossier-run.mjs`.

## Missions 14 and 06: Takar Settle v2

[`TakarSettle` v2](https://sepolia.etherscan.io/address/0xcb35d51094335141a986a429bA546b7955705187) runs on Sepolia at `0xcb35d51094335141a986a429bA546b7955705187`, with a 10-minute liveness. Source is in `onchain/src`, with 11 Foundry tests.

The dispute window follows the optimistic-oracle pattern (UMA):
1. The payer locks test USDC for a payee against a condition in `terms`.
2. After `resolveAfter`, Takar buys the answer through Telegraph and **proposes** pay or refund, with the signal hashes.
3. During liveness the payer and the payee may each **dispute** once. A dispute voids the proposal, and the same signal set cannot be proposed again.
4. After liveness, **anyone** finalizes.

| | Mission 14, conditional escrow | Mission 06, drought cover |
|---|---|---|
| Condition | a real-world event resolves yes | recorded rain over a period stays under a trigger |
| Bought | EVENT_OUTCOME from Takar Outcome by id plus the ranked route; **two miners must agree** (the contract refuses fewer than two distinct signals) | WEATHER_FORECAST_VERIFY per day; every day's signal goes on-chain |
| Second source | the second miner | **NASA POWER** (MERRA-2 reanalysis) must put the period on the same side of the trigger |
| Holds (never pays) when | miners disagree, fewer than two answer, or the event is unresolved | a day is missing, or the sources disagree |

| Step | How |
|---|---|
| Run | `npm run settle -- open-event --question "Did Argentina win the 2022 FIFA World Cup?" --after 1`, then `npm run settle -- run` (proposes), and `run` again after 10 minutes (finalizes). |
| Dispute | `npm run settle -- dispute --id <n> --as payee` during liveness. |
| Check | `receipts/settlements.jsonl`: every step (`propose`, `dispute`, `finalize`, `hold`) with its reasons, answers, signals and transaction. |
| Break | A future event stays open. A disputed proposal cannot come back with the same evidence. An early proposal, one with a single signal, a repeated signal or a dispute by a third party are all rejected (Foundry tests). |

Live on 21 Nov, every branch ran:

| Deal | What happened |
|---|---|
| 0, Argentina won 2022? | two miners agree yes → proposed → finalized, payee paid |
| 1, France won 2022? | two miners agree no → proposed → **disputed by the payee** → re-proposed with new signals → finalized, payer refunded |
| 2, Bandung 10–12 Nov, under 30 mm | Telegraph 9 mm, NASA POWER 40.2 mm → **held** |
| 3, Kupang 14–16 Nov, under 30 mm | Telegraph 13.1 mm, NASA POWER 4.3 mm, both under → proposed → finalized, payee paid |

v1 (`0xfB5E…2808`) settled five deals on 20 Nov on one answer, with no window; its rows are marked v1 on the board.

Trust, stated plainly: the resolver key is ours. What limits it is the quorum, the second source, the window in which either party can dispute, and that every step points at public Telegraph signals.

TakarSettle4 (0x2A615f7D3E52e9Ee68AB8CaaE3385bcbACCB2aBd) adds escalation: once both parties have disputed, every resolver must back the decision. The first demo instance ran with threshold 1 to make the escalation visible; at threshold 1 resolver 2's own check is advisory, so `scripts/settle3.mjs` refuses to deploy below 2 without `--unsafe-single`.

**Panel of three, threshold 2 (22 Nov):** [TakarSettle4 0xA8EC319EE7DA4cDA9B45723E167219B492E92e82](https://sepolia.etherscan.io/address/0xA8EC319EE7DA4cDA9B45723E167219B492E92e82) with resolvers Takar agent, Takar server and a third key (`scripts/settle3.mjs --v4 --panel3`, `receipts/settlements4p.jsonl`). One deal (Siemens AG, a sanctions screen) went the whole way: resolver 1 proposed, resolver 2 checked both Telegraph signals and Praman's OFAC screen itself and seconded (2 of 3, window open); the payer disputed with a 0.5 bond; the resolvers decided again (2 of 3); the payee disputed too, so the contract required the **whole panel**: resolver 2 seconded, the window stayed shut at 2 of 3, and resolver 3 ran its own check and seconded (3 of 3); after the window the contract paid the supplier and the screens were attested on EAS. Same bytecode as the v4 above, so Sourcify already matches it. The three keys are all Takar's today; `--extra <address>` seats another team's key, which then signs on its own, and we have offered Praman that seat.

**TakarBond2, permissionless claims** (Sepolia `0x533eba10dEbb75530fDBC770162Ed9417DE9278f`, deployed 6 Dec next to v1, which the desk CI keeps using). Borrowed from UMA's optimistic oracle and from bug bounties: anyone, not only a verifier, may file a claim by posting 0.2 test USDC. A verifier still has to endorse it before it pays, so a stake cannot be drained while its operator is away. If the operator contests and the claim is not backed by every verifier, the filer's bond goes to the operator: a false claim costs whoever filed it. A claim nobody endorses lapses after two windows and its bond comes back. 5 Foundry tests in `onchain/test/TakarBond2.t.sol`.

## Two operators that check each other: Truvian (6 Dec)

Takar had already bought 23 answers from Truvian's miner 6194 (pool depth and token supply; 21 usable). By agreement with its builder, the #51 and #54 desks now ask 6194 first for TOKEN_TOTAL_SUPPLY and LIQUIDITY_DEPTH (`PINS` in `scripts/desks.mjs`). The pin changes the order, not the checks: 6194's answer is still compared with a miner from another operator and with Takar's own chain read, and the pin lapses by itself once the open EAS record holds more wrong answers than right ones for 6194 (`order()` in `lib/second.mjs`, tested in `lib/second.test.mjs`). Truvian then added a per-chain breakdown at our request (`by_chain` on the signal record); the stablecoin desk now reads it and checks the Ethereum part against its own contract read (`perChain()` in `lib/desks.mjs`). Checked live on 6 Dec: PYUSD Ethereum 1,374,280,352 (signal `0x9a22e8c3…afb0`) against Takar's read of 1,374,050,509, within 0.02% as supply moved; Since the same day Takar also reads every chain it can itself (`lib/supply.mjs`: the token contract on Ethereum, Base, Arbitrum, OP, Polygon and BNB, the mint on Solana, each address checked on chain by symbol and decimals) and judges every per-chain figure, not only Ethereum's (`judgeByChain`, `lib/supply.test.mjs`). A fresh PYUSD answer (signal `0x29f7e15e…5529`) matched on both chains it reports: Ethereum 1,374,087,629 and Solana 727,720,418, against Takar's own reads. In the desk run of 7 Dec 08:10 UTC, 6194's breakdowns matched Takar's own reads on every chain they report: USDC on 7 chains, USDT on 6, PYUSD on 2 (15 of 15). That run also fixed a bug found the same morning: 6194 serves TOKEN_TOTAL_SUPPLY but had not been scored there yet, so the leaderboard left it out and the pin never applied. A pinned miner is now taken from the intent's own listing (`withPins()` in `lib/second.mjs`, tested). In the other direction, Truvian Resolve now asks Takar Outcome (6114) first, as a pinned miner, on every market decision. Checked on the node (7 Dec): Truvian's buyer wallet `0x29476125898638c8634a97fdca8994530e8c9055` bought these answers from `takar-outcome` on 25 Nov, and each one is right: [`0xb42eb25b…4782`](https://devnode.telegraphprotocol.com/engine/v1/signal/0xb42eb25bfc5535ba0fc61cab115bc858d1a13d01d26aa726ba32a4a033624782) "Did Donald Trump win the 2024 US Presidential Election?" yes; [`0x98fe3e84…d943`](https://devnode.telegraphprotocol.com/engine/v1/signal/0x98fe3e84be9da1416a063d7e1f0d1cc41d00ba4849040ba3fb6a5e8970fed943) "The Philadelphia Eagles win Super Bowl LIX?" yes; [`0xbf6f2b42…2999`](https://devnode.telegraphprotocol.com/engine/v1/signal/0xbf6f2b421d3783f40b0b021e29a004f98a85356956015f3539e9638704f32999) "Did the US and Ukraine sign a minerals deal before April 1?" no (it was signed on 30 April 2025).

## Watch list and error budget (6 Dec)

The open record now gives each miner a status, shown by `/api/reputation` and used when ordering who is asked (`minerStatus()` in `lib/reputation.mjs`, `order()` in `lib/second.mjs`, tested in `lib/second.test.mjs`). WATCH, borrowed from credit-rating watch lists: caught wrong at least twice and in 20% or more of judged answers, so it is asked after every miner in good standing. OVER_BUDGET, borrowed from SRE error budgets: wrong in more than half of at least three judged answers, so it is asked only when no other miner is left. Unusable answers are retried, not counted as wrong, and both statuses clear as right answers accumulate. On VALIDATOR_PERFORMANCE today: 6220 and 6255 ok, ChainSight 6204 on watch (15 right, 6 wrong), TxLens 6121 over budget (0 right, 7 wrong).

## Disputes and confidence (7 Dec)

- **Disputes, borrowed from credit bureaus (FCRA):** a miner's operator can dispute a desk verdict through a GitHub issue ([template](.github/ISSUE_TEMPLATE/dispute-a-verdict.md)). Takar re-checks the answer against the chain and records `upheld` or `rejected` in `receipts/disputes.jsonl`; an upheld dispute withdraws every verdict on that signal from `/api/reputation` and from the order miners are asked in (`withdrawnSignals()` in `lib/reputation.mjs`, tested). None filed yet.
- **Confidence per figure, borrowed from Bloomberg's BVAL score:** each stablecoin supply and price on the desk says how many independent sources agree with the reference (Takar's own chain read, or Chainlink for price): high for three or more, medium for two, low for one (`confidence()` in `lib/desks.mjs`, tested).

## Stake behind answers: TakarBond (Sepolia `0x61d77f40752f839756f8cDb9485c4A3D12E0C904`)

The chain desks already prove which paid answers were wrong; TakarBond makes that cost the operator. An operator stakes test USDC behind a miner id. When a desk catches that miner contradicting the chain, `scripts/bond.mjs sweep` (run by the desk CI after each EAS write) files a claim naming the answer's Telegraph signal, and the buyer is paid 0.10 USDC from the stake. The operator has one hour to contest; a contested claim pays only if all three verifiers approve (Takar's desk wallet, Takar's agent, and Praman's outside seat), so Takar cannot slash a bond on its own. A signal is claimed once, a claim never exceeds the free stake, and exits wait two days while the stake stays slashable (the EigenLayer withdrawal-delay rule). Foundry: 7 tests in `onchain/test/TakarBond.t.sol`; the claim builder has its own tests in `lib/bond.test.mjs`.

Live state, honestly: Takar staked 1 USDC behind its own miner 6114 ([tx](https://sepolia.etherscan.io/tx/0xe5ea4622278ba565acd7797d86688fd4350e191402ba7c4bf0f46381bd91f4b5)). IMPRINT, another Season II team, staked 5 USDC behind Quay (6230) on 7 Dec ([tx](https://sepolia.etherscan.io/tx/0x5fc0b17b32a36227eda2af7a5a5a3d42cd3f1284399c03f54aa7de6e1fe13fdf)). The 20 paid answers the desks caught contradicting the chain came from miners 6121, 6204, 6255 and 6270, whose operators have not staked, so no claim has been filed. The point is the rule: an operator who stakes is paid for being right and pays for being wrong, from receipts anyone can re-check. Snapshot: https://takar-telegraph.vercel.app/desks.html#bond.

**Stakers sit on the panel (Kleros-style juror sampling).** `node scripts/bond.mjs draw` draws the next Trade Assurance deal's outside resolver seat from TakarBond stakers, weighted by stake. The seed is the latest finalized Sepolia block hash. Takar's own wallets and the deal's parties are never drawn (`drawSeat` in `lib/bond.mjs`, 7 checks; an operator on its way out is never drawn). First draw, 8 Dec, block 12,293,617: miner 6230 (IMPRINT). With one eligible staker the draw is forced; it becomes a lottery as stakers join. Anyone can redo it from [panel-draw.json](receipts/bond/panel-draw.json) and status.json.

## Miner: Takar Outcome

- Endpoint: `POST https://takar-outcome.vercel.app/api/resolve {"event": "..."}`. Registration YAML: `miner/takar-outcome.yaml`. Node id 6114 (registration id; the YAML id 20261117 was retired on 2 Dec).
- It uses four sources, in order:
  - **A settled Polymarket market.** An exact title match (ignoring a trailing "Resolution" or "Resolve this market"), or a dated fixture matched by slug, date and full event title. The market must be closed, with a final price of 0.99 or more.
  - **A published data series, for price and rate thresholds (since 22 Nov).** Bitcoin and Ether (Coinbase), S&P 500, WTI and Brent *spot*, US gasoline and US unemployment, from FRED, read by code with no model (`lib/numeric.mjs`). It does not take a deadline with no start date, a conditional, "again", a comparison with another series, oil without the word "spot" (futures can sit far from spot: Brent spot reached 138 in April 2026 while futures stayed under 100), or a window that was already past its threshold on day one. Within the series' margin of the threshold it answers `unresolved` (3% for crypto, 10% for "never crossed", since a daily close hides intraday wicks). FRED refuses data-centre IPs, so a GitHub Action copies FRED's own CSVs into `data/series/` daily and the miner reads that copy; an outage is answered `unresolved` with the reason.
    - Why: our own scorecard had left 23 of 38 contested questions unresolved, most of them prices. It now settles 15 of our 59 scorecard questions, all right.
    - Measured on resolved Manifold markets it was not tuned on (`scripts/numeric-holdout.mjs`, receipts in `receipts/numeric-holdout-*.json`). Every round is reported, including the bad one:

      | Round | Answered | Right | Wrong | Then fixed |
      |---|---|---|---|---|
      | Holdout 2 | 29 | 28 | 1 (a comparison with the Nasdaq) | comparisons not taken |
      | Holdout 3 | 57 | 50 | 7 (4 markets opened mid-window, 1 intraday crash, 1 "8000 BTC" read as a price, 1 more mid-window) | 10% miss margin, "$" needed, day-one rule |
      | **Holdout 4, final rules, never seen** | **37** | **37** | **0** | |

      Two holdout-3 questions are still answered against the market ("Bitcoin below $80K in 2025?": it closed at 76,252 on 7 April 2025; the market was opened later). The node's questions carry no creation date, so that ambiguity cannot be removed.
  - **ESPN's scoreboard, for dated games (since 22 Nov).** Football (top five leagues, UEFA, MLS), NBA, WNBA, NHL, NFL and MLB: win, avoid defeat, draw, spread and total, read by code (`lib/sports.mjs`). Exactly one game that day must name both teams; an unfinished game, a push, or a result after extra time or penalties is `unresolved`. Checked against openfootball, an independent source: 100 of 100 right (`receipts/sports-check.json`). Why: the node's recent EVENT_OUTCOME asks are mostly dated fixtures ("Did TSG Hoffenheim win the match against FSV Mainz 05 on 2024-12-01"), which Wikipedia prose does not settle; epochs 31 to 34 scored 0 while other miners scored 0.98.
  - **Wikipedia.** The prose plus the table rows that name the question's year or terms. Every yes or no carries a sentence or table row quoted word for word, checked in code; a quote may not run across two rows.
- Every answer states `confidence` (`high` for a settled market or a data series, `medium` for a checked quote, `none` for unresolved) and the `resolution_rule` it rests on.
- Network evidence: ranked #1 in epoch 16 at 0.9622, with every spot check passed. Epochs 18–28 scored 0: every graded ask came back `unresolved`. One cause was ours (the "Resolution" suffix, fixed 21 Nov). The other is asks that name no event at all, which no source can settle. Reported in [bounties#225](https://github.com/telegraphprotocol/bounties/issues/225), with data and without quoting graded material. After the fix, epoch 30 scored 0.9993 (rank #2). We do not pick epochs.
- Known gaps:
  - Titles that match several markets ("Bitcoin Up or Down - February 28" with no time).
  - Fixtures Polymarket never listed.
  - Vague questions.

  All are answered `unresolved` rather than guessed.

## Evaluator: Takar Outcome evaluator (rejected)

Details are in `evaluator/README.md`. Registration 156 was **rejected** on 20 Nov: on the node's 15 public pairs it ordered 7 correctly (46.7%, floor 70%). Our 99.8% was measured on 537 held-out pairs we generated (length baseline 50.8%, bag-of-words 62.2%), and it did not transfer to the network's material.

We did not capture or train on the node's pairs, and we did not seed the family's evaluation pool, because its hidden half grades adapters, ours included. It is kept as a documented negative result: the data, the training run and the rejection are all public. We do not claim it as a qualifying Evaluators entry.

## Seen on Anjoman

Anjoman's public Explore page lists every signal. On 22 Nov it showed our native asks to Takar Outcome the way another app would make them (`scripts/native-ask-example.mjs`): the first returned an error and cost $0.00 (our handler read GET parameters only from the query; fixed), the second succeeded for $0.01 with the Super Bowl LIX score in `data.scores` (signal 0xe8424c…ce080f). Screenshot: `media/anjoman-signal-feed.png`.

## What is not claimed

Real machines, production traffic or paying customers. The fleet is simulated, and every purchase is testnet. The scorecard is 28 markets, plus 37 contested ones; both samples are small and the intervals say so. Settle v2 had one resolver and no dispute bond; v3 added a second resolver and a bond, and v4/v5 a panel of three whose third seat is Praman Desk's own wallet. Two of the three seats are still Takar's keys, and no contract can check on chain that a signal is Telegraph's. The Trade Assurance orders are illustrative (the supplier is not a real company, the amount is test USDC scaled 1:12,400); the ship, the miners and every settlement are real. The Mission 05 note is one brief with eight claims. Our miner answers few of the scorecard's markets; the confirmations there come mostly from PREFLIGHT, and the board shows it.
