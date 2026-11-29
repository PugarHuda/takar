# Trade Assurance case: TakarSettle6 deal 2

Contract: https://sepolia.etherscan.io/address/0x789844606ca3c8693e2cebf2e1b065314f1e8013 · state now: **settled** · escrow 1.00 test USDC

**Order:** PO-7781: 1,000 stainless fasteners kits at USD 12.40, Tallinn -> Helsinki, delivered (DAP Helsinki West Harbour)  
**Supplier:** Harju Metal OÜ (illustrative supplier) · **Ship:** FINLANDIA → Helsinki West Harbour  
**Terms on chain:** Pays the supplier when FINLANDIA is berthed at Helsinki West Harbour (two vessel miners on different operators), the invoice reconciles with the PO and goods-received note (two reconcile miners), and the supplier screens clear (two screening miners + Praman). Disagreement = review, not payment. Test USDC, scaled 1:12,400. After arrival is recorded the buyer has 30 minutes to confirm or object; silence releases the payment (automatic confirmation).

_Illustrative order (the supplier is not a real company; test USDC scaled 1:12,400). The ship, the miners, every paid answer and every transaction are real, on Ethereum Sepolia._

## Steps

| When (UTC) | Step | Outcome | Tx |
|---|---|---|---|
| 2026-11-29 02:26 | open |  | [0xc8591378…](https://sepolia.etherscan.io/tx/0xc8591378cd8564c300ee186f9a6a70f2dd087ef476b5ab32caea141799ffc368) |
| 2026-11-29 02:27 | arrival |  | [0xd7c98205…](https://sepolia.etherscan.io/tx/0xd7c98205b20a045955a412f79f86c3dbce0215325a9d07c3e41b1db38358e214) |
| 2026-11-29 02:35 | sign |  |  |
| 2026-11-29 02:35 | sign |  |  |
| 2026-11-29 02:58 | release | supplier 1.00, buyer 0.00 | [0xf3e1cf4f…](https://sepolia.etherscan.io/tx/0xf3e1cf4f19144e403b616348ac1ad961e19cbbc79efdee8823295ec4f22c6f22) |

## Evidence rounds, re-decided

| When (UTC) | Recorded | Replayed | Arrival / Goods / Supplier | Port record | Identity | Signals |
|---|---|---|---|---|---|---|

Replay: every round re-decides to what was recorded. Re-run: `node scripts/case-file.mjs --signals`. Each signal: `https://devnode.telegraphprotocol.com/engine/v1/signal/<hash>`.
