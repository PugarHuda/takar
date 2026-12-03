// GET /api/validators?ids=206,1000,5000
//
// The validator desk's rules on your own validators, live and free: Takar reads the beacon chain's
// attestation rewards for the newest finalized epoch the public node serves, and returns each
// validator's effective balance, missed votes, their cause and what the shortfall costs. No paid
// Telegraph asks here; the scheduled desk buys those and checks them against the same chain.
import { attestationIncident, idealFor, exposure } from "../lib/desks.mjs";

const BEACON = process.env.BEACON ?? "https://ethereum-beacon-api.publicnode.com";
const get = async (p, body) => {
  const r = await fetch(BEACON + p, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {});
  if (!r.ok) throw new Error(`beacon ${p.split("/").slice(0, 5).join("/")} -> ${r.status}`);
  return r.json();
};

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Content-Type", "application/json");
  const raw = String(req.query?.ids ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!raw.every((i) => /^\d{1,8}$/.test(i))) return res.status(400).json({ error: "ids: 1 to 50 validator indices, comma separated" });
  const ids = [...new Set(raw.map((i) => String(Number(i))))]; // "007" is validator 7, as the beacon names it
  if (!ids.length || ids.length > 50) return res.status(400).json({ error: "ids: 1 to 50 validator indices, comma separated" });
  try {
    const head = (await get("/eth/v1/beacon/headers/finalized")).data.header.message;
    const epoch = Math.floor(Number(head.slot) / 32) - 1; // the newest epoch whose rewards the public node still serves
    const vals = (await get(`/eth/v1/beacon/states/${head.state_root}/validators?id=${ids.join(",")}`)).data;
    const active = vals.filter((v) => /^active/.test(v.status));
    const rw = active.length ? (await get(`/eth/v1/beacon/rewards/attestations/${epoch}`, active.map((v) => v.index))).data : { total_rewards: [], ideal_rewards: [] };
    const byIdx = new Map(rw.total_rewards.map((r) => [String(r.validator_index), r]));
    const validators = vals.map((v) => {
      const inc = attestationIncident({ index: v.index, status: v.status, slashed: v.validator.slashed }, byIdx.get(v.index) ?? {}, idealFor(rw.ideal_rewards, v.validator.effective_balance) ?? {});
      return { index: Number(v.index), status: v.status, effectiveBalanceGwei: Number(v.validator.effective_balance), effectiveBalanceEth: Number(v.validator.effective_balance) / 1e9,
        consolidated: Number(v.validator.effective_balance) > 32e9, withdrawal: "0x" + v.validator.withdrawal_credentials.slice(26), missed: inc.missed ?? [], cause: inc.cause, shortfallGwei: inc.shortfallGwei,
        perDayEthIfItPersists: inc.shortfallGwei ? exposure(inc.shortfallGwei, 0).dayEth : 0 };
    });
    const unknown = ids.filter((i) => !vals.some((v) => String(v.index) === i));
    res.setHeader("Cache-Control", "s-maxage=60");
    return res.status(200).json({ epoch, stateRoot: head.state_root, beacon: BEACON, validators, unknown, page: "https://takar-telegraph.vercel.app/desks.html#validators" });
  } catch (err) {
    return res.status(503).json({ error: String(err.message).slice(0, 200) });
  }
}
