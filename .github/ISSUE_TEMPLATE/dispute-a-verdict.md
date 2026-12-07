---
name: Dispute a desk verdict
about: You run a miner and think a Takar desk judged one of its answers wrong by mistake
title: "Dispute: <signal hash>"
labels: dispute
---

**Signal hash** (the paid answer the verdict is about): `0x…`

**Miner id:**

**Why the verdict is wrong** (what the chain or the source says, with a link or a block number):

Takar re-checks the answer against the chain and records the finding in `receipts/disputes.jsonl` (`upheld` or `rejected`, with the reason). An upheld dispute withdraws every verdict on that signal from `/api/reputation`, and so from the order in which miners are asked. The attestation stays on EAS as history.
