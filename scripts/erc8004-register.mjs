// Register Takar as an agent on the ERC-8004 Identity Registry (Ethereum Sepolia), pointing at agent.json.
//   node --env-file=.env scripts/erc8004-register.mjs
// Refuses to run twice: if receipts/erc8004-registration.json exists, Takar is already registered.
// Afterwards, deploy so agent.json (with its agentId) is live at the URI the registry holds.
import { ethers } from "ethers";
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const R = "0x8004A818BFB912233c491871b3d84c89A494BD9e"; // "AgentIdentity", same address on Sepolia and Base Sepolia
const URI = "https://takar-telegraph.vercel.app/agent.json";
if (existsSync("receipts/erc8004-registration.json")) { console.log("already registered:", readFileSync("receipts/erc8004-registration.json", "utf8")); process.exit(0); }
const p = new ethers.JsonRpcProvider(process.env.RPC ?? "https://ethereum-sepolia-rpc.publicnode.com", 11155111, { staticNetwork: true });
const w = new ethers.Wallet(process.env.AGENT_PRIVATE_KEY, p);
const c = new ethers.Contract(R, ["function register(string agentURI) returns (uint256)", "event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)"], w);
const t = await c["register(string)"](URI);
console.log("sent", t.hash);
const rc = await t.wait();
const id = rc.logs.map((l) => { try { return c.interface.parseLog(l); } catch { return null; } }).find((e) => e?.name === "Transfer")?.args.tokenId;
console.log("agentId", String(id));
const j = JSON.parse(readFileSync("agent.json", "utf8"));
j.registrations = [{ agentId: Number(id), agentRegistry: `eip155:11155111:${R}` }];
writeFileSync("agent.json", JSON.stringify(j, null, 2) + "\n");
writeFileSync("receipts/erc8004-registration.json", JSON.stringify({ at: new Date().toISOString(), registry: R, chain: "eip155:11155111", agentId: Number(id), agentURI: URI, tx: t.hash, owner: w.address }, null, 2) + "\n");
console.log(`https://sepolia.etherscan.io/tx/${t.hash}`);
