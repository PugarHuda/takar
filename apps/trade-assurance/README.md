# Takar Trade Assurance

An Alibaba Trade Assurance-style escrow for physical goods: the buyer's payment sits in a Sepolia contract and is released only when independent Telegraph evidence agrees (two AIS operators, the port's own record, invoice reconciliation, sanctions, a signed goods receipt bound to the port call). Disagreement goes to a panel with another team's seat (Praman Desk).

Live: https://takar-telegraph.vercel.app/trade.html · Video (4:20): https://takar-telegraph.vercel.app/media/takar-trade-assurance.mp4

This product lives in the Takar repository; its parts:

| Part | Path |
|---|---|
| Decision rules (PAY / HOLD / REVIEW), 94 checks + replay | [`lib/trade.mjs`](../../lib/trade.mjs), [`lib/trade.test.mjs`](../../lib/trade.test.mjs) |
| Runner: open, check, panel, dispute, finalize | [`scripts/trade-assurance.mjs`](../../scripts/trade-assurance.mjs) |
| Contracts (panel, split + bond, buyer timing) | [`onchain/src/TakarSettle4.sol`](../../onchain/src/TakarSettle4.sol), [`TakarSettle5.sol`](../../onchain/src/TakarSettle5.sol), [`TakarSettle6.sol`](../../onchain/src/TakarSettle6.sol) |
| Solana devnet escrow, 2 of 3 attestors | [`solana/`](../../solana) |
| Keeper (permissionless finalize) | [`scripts/keeper.mjs`](../../scripts/keeper.mjs), [`.github/workflows/keeper.yml`](../../.github/workflows/keeper.yml) |
| Case files: every round re-decided from stored answers | [`scripts/case-file.mjs`](../../scripts/case-file.mjs), [`receipts/trade-assurance/`](../../receipts/trade-assurance) |
| Page | [`trade.html`](../../trade.html) |

Run: `npm install && npm test` from the repository root; `cd onchain && forge test`. Details and transactions: [JUDGE.md](../../JUDGE.md).
