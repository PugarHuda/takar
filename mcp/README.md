# takar-mcp

Twelve tools for any MCP client (Claude Desktop, Claude Code, Cursor, and so on).
There are no dependencies, no API key and no wallet.

```json
{ "mcpServers": { "takar": { "command": "npx", "args": ["-y", "takar-mcp"] } } }
```

| Tool | What it returns |
|---|---|
| `resolve_event` | Whether a real-world event happened, or who won it. Every yes or no answer carries a sentence quoted word for word from the cited Wikipedia article, checked in code. Events that have not ended, or that the sources do not settle, come back as `unresolved` instead of a guess. It is the same resolver as the Takar Outcome miner on Telegraph. |
| `forecast_scorecard` | The Mission 13 forecast scorecard: prediction-market prices 7 days before close, Brier-scored against outcomes bought through Telegraph. The Ed25519 signature is checked against Takar's **pinned** public key, so an edited scorecard reports `verified: false`. |
| `intent_ranking` | Live miner ranking for any Telegraph intent, read from the node's leaderboard. It walks back through epochs, because the latest epoch lists only the intents it scored. |
| `second_opinion` | Two miners from different operators answer the same intent and are compared field by field, never averaged. Free through Takar's testnet escrow; set `TAKAR_PAYER_KEY` to pay from your own escrow with no limit. Every call is recorded on EAS. Pass `insured: true` to ask only miners with a TakarBond stake. |
| `miner_reputation` | Miners ranked from an open EAS schema of who was right, with Wilson intervals and a status (`ok`, `watch`, `over_budget`); upheld disputes are withdrawn. Filter by intent or attester. |
| `miner_report` | Why a miner scored what it scored: per-epoch scores and failure reasons, spot checks, its paid record, and flags such as a 0 with no failure reason. |
| `network_check` | `operators`: miners grouped by fee address, and per intent how many independent operators exist, with the Nakamoto coefficient (fewest operators running more than half the miners). `disagreement`: how often miners from different operators disagree, per intent. `signal`: a signal hash on the node, in Takar's ledger, and inside its EAS-anchored Merkle root. |
| `trade_case` | Takar Trade Assurance case files (an Alibaba-style escrow on Sepolia with Praman Desk on the panel): the order, every step with its transaction, and every evidence round re-decided from its stored answers with the same rules. Omit `case` to list them. |
| `verify_signal` | Fetch a Telegraph signal from the node and recompute its hash from the payload (keccak256 of canonical JSON). `matches: true` means the stored request and answer are what the signal committed to. Integrity, not authorship: the node does not sign. |
| `verify_countersign` | Verify a Countersign shipment memo: recompute its digest, recover the EIP-191 signer against the pinned agent, and check it is about the PO and, with `deal`, the exact deal (chain, contract, deal id) you give. Returns release, hold or unusable. |
| `miner_stakes` | Which miners have stake behind their answers (TakarBond on Sepolia): operator, amount staked and under claim, open claims, and how many paid answers the desks caught contradicting the chain, per miner. |
| `chain_desk` | Takar's chain desks (use cases #47, #51, #54), latest run: `validators` (missed attestations, cause, cost), `stablecoins` (supply, reserves, peg, exit depth → HOLD / WATCH / REDUCE), `settlements` (routes vs Takar's Uniswap quote, Sepolia ↔ Solana reconciliation) or `audit` (paid answers wrong on their own, none used). |

Environment overrides: `TAKAR_RESOLVER`, `TELEGRAPH_NODE`, `TAKAR_SCORECARD`.

```bash
node test.mjs            # 4 offline signature checks + 7 live checks
node test.mjs --offline
```

Source: https://github.com/PugarHuda/takar (`mcp/`). MIT.
