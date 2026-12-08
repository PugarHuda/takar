export const BOND_ADDRESS = "0x61d77f40752f839756f8cDb9485c4A3D12E0C904"; // TakarBond on Ethereum Sepolia
export const BOND_ABI = ["function bonds(uint64) view returns (address operator, uint96 amount, uint96 reserved, uint64 unlockAt)"];

// What stands behind each answering miner: the free stake a buyer could be paid from if the chain proves it wrong.
export async function stakesFor(contract, minerIds) {
  const out = {};
  for (const id of [...new Set(minerIds.map(String))].filter((x) => /^\d+$/.test(x))) {
    const b = await contract.bonds(id).catch(() => null);
    if (b && b.amount > 0n) out[id] = { operator: b.operator, stakedUsdc: Number(b.amount) / 1e6, freeUsdc: Number(b.amount - b.reserved) / 1e6, exiting: b.unlockAt > 0n };
  }
  return out;
}

// Turns desk verdicts into TakarBond claims: every paid answer the chain contradicted, from a miner
// whose operator has staked, becomes one claim naming that answer's signal.

// Walks a desk receipt and yields { miner, signal, intent, params, value, chain, run } for each
// answer that contradicts the chain. A check carries `answers` (miner, signal) and `vsChain` (miner, state).
export function contradicted(desk) {
  const out = [];
  const walk = (o) => {
    if (Array.isArray(o)) return o.forEach(walk);
    if (!o || typeof o !== "object") return;
    if (Array.isArray(o.answers) && Array.isArray(o.vsChain)) {
      for (const v of o.vsChain) {
        if (v.state !== "contradicts chain") continue;
        const a = o.answers.find((x) => String(x.miner) === String(v.miner) && x.signal);
        if (a) out.push({ miner: String(v.miner), signal: a.signal, intent: o.intent ?? null, params: o.params ?? null, value: v.value ?? null, chain: v.chain ?? o.chain ?? null, run: desk.run ?? null });
      }
    }
    Object.values(o).forEach(walk);
  };
  walk(desk);
  // one claim per signal, whichever receipt saw it first
  const first = new Map();
  for (const c of out) if (!first.has(c.signal)) first.set(c.signal, c);
  return [...first.values()];
}

// Claims to file: contradicted answers of bonded miners, minus signals already claimed, each capped
// at `cover` and at what is left of the free stake.
export function toClaim(found, bonds, claimed, cover) {
  const free = new Map(Object.entries(bonds).map(([m, b]) => [m, BigInt(b.amount) - BigInt(b.reserved)]));
  const out = [];
  for (const c of found) {
    if (claimed.has(c.signal.toLowerCase()) || !free.has(c.miner)) continue;
    const left = free.get(c.miner);
    const amount = left < BigInt(cover) ? left : BigInt(cover);
    if (amount <= 0n) continue;
    free.set(c.miner, left - amount);
    out.push({ ...c, amount });
  }
  return out;
}

export const evidenceText = (c) =>
  `${c.intent ?? "answer"} ${c.params ? JSON.stringify(c.params) : ""}: miner said ${c.value}, chain says ${c.chain} (desk run ${c.run})`.replace(/\s+/g, " ").trim();

// A Trade Assurance resolver seat drawn from the operators who stake on TakarBond (Kleros-style juror
// sampling): weighted by stake, seeded by a Sepolia block hash so anyone can redo the draw, and never
// a party to the deal or Takar itself. bonds: [{ miner, operator, stakedUsdc }]; seed: 0x-prefixed hash.
export function drawSeat(bonds, seed, exclude = []) {
  const out = new Set(exclude.map((a) => a.toLowerCase()));
  const pool = bonds
    .filter((b) => b.stakedUsdc > 0 && !b.unlockAt && !out.has(b.operator.toLowerCase())) // an operator on its way out does not sit
    .map((b) => ({ ...b, micro: BigInt(Math.round(b.stakedUsdc * 1e6)) }))
    .sort((a, b) => Number(a.miner) - Number(b.miner));
  const total = pool.reduce((s, b) => s + b.micro, 0n);
  if (!total) return null;
  const ticket = BigInt(seed) % total;
  let acc = 0n;
  for (const b of pool) { acc += b.micro; if (ticket < acc) return { miner: b.miner, operator: b.operator, ticket: ticket.toString(), totalMicro: total.toString(), pool: pool.length }; }
}
