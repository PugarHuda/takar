// Fails (exit 1) when the payer's Telegraph escrow, as the node's ledger counts it, is below a floor.
// The desks catch their own errors so the receipts still get written; without this an empty escrow
// only shows as "payment signed and refused" in the receipts (7 Dec: 14 hours unnoticed).
//   node scripts/escrow-check.mjs            floor 0.5 USDC (ESCROW_FLOOR_USDC to change)
import { ethers } from "ethers";

const NODE = process.env.TELEGRAPH_NODE ?? "https://devnode.telegraphprotocol.com";
const floor = Number(process.env.ESCROW_FLOOR_USDC ?? 0.5);
if (!process.env.AGENT_PRIVATE_KEY) { console.log("escrow check: no AGENT_PRIVATE_KEY, skipped"); process.exit(0); }
const address = new ethers.Wallet(process.env.AGENT_PRIVATE_KEY).address;
const acct = await fetch(`${NODE}/v1/ledger/account/${address}`, { signal: AbortSignal.timeout(20_000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
if (!acct) { console.log(`escrow check: ledger unreadable for ${address}`); process.exit(1); }
const available = Number(acct.available ?? 0) / 1e6;
console.log(`escrow check: ${address} available ${available} USDC at root ${acct.active_root?.epoch_id} (floor ${floor})`);
if (available < floor) {
  console.log(`escrow below the floor: paid asks will be refused. Top up (scripts/fund-v2.mjs); a deposit counts from the node's next ledger root.`);
  process.exit(1);
}
