// Extra clips for the Trade Assurance video v2 (1280x720, real pages).
//   node record-v2.mjs verify | solana | v6
import { chromium } from "playwright-core";
import { renameSync, mkdirSync } from "node:fs";
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const SITE = "https://takar-telegraph.vercel.app";
mkdirSync("rec", { recursive: true });
const b = await chromium.launch({ executablePath: CHROME, headless: true });
const rec = async (name, secs, act) => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: "rec", size: { width: 1280, height: 720 } } });
  const p = await ctx.newPage(); await act(p, secs * 1000);
  const v = p.video(); await ctx.close(); renameSync(await v.path(), `public/${name}`); console.log(name);
};
const glide = (p, to, ms) => p.evaluate(([z, ms]) => new Promise((done) => { const a = scrollY, t0 = performance.now(); const st = (t) => { const k = Math.min(1, (t - t0) / ms); scrollTo(0, a + (z - a) * (k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2)); k < 1 ? requestAnimationFrame(st) : done(); }; requestAnimationFrame(st); }), [to, ms]);
const which = process.argv[2];
if (which === "verify") await rec("trade-verify.webm", 20, async (p) => {
  await p.goto(`${SITE}/verify.html`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(2500);
  await p.click("#re-form button"); await p.waitForSelector("#re-out table", { timeout: 60000 }); await p.waitForTimeout(1500);
  const y = await p.$eval("#re-out", (e) => e.getBoundingClientRect().top + scrollY - 120); await glide(p, y, 3000); await p.waitForTimeout(2500);
  await glide(p, y + 450, 4000); await p.waitForTimeout(2000);
  const s = await p.$eval("#sig-h", (e) => e.getBoundingClientRect().top + scrollY - 60); await glide(p, s, 2500);
  await p.click("#sig-form button"); await p.waitForTimeout(4000);
});
if (which === "solana") await rec("trade-solana.webm", 17, async (p) => {
  await p.goto(`${SITE}/trade.html`, { waitUntil: "domcontentloaded" }); await p.waitForSelector("#solana table", { timeout: 60000 }); await p.waitForTimeout(1500);
  const y = await p.$eval("#sol-h", (e) => e.getBoundingClientRect().top + scrollY - 40); await p.evaluate((y) => scrollTo(0, y - 500), y); await p.waitForTimeout(800);
  await glide(p, y, 3000); await p.waitForTimeout(12000);
});
if (which === "v6") await rec("trade-v6.webm", 18, async (p) => {
  await p.goto(`${SITE}/trade.html`, { waitUntil: "domcontentloaded" }); await p.waitForSelector("#cases section h2", { timeout: 60000 }); await p.waitForTimeout(2500);
  const [y0, h] = await p.$$eval("#cases section", (ss) => { const s = ss.find((x) => /FINLANDIA/i.test(x.innerText)) ?? ss.at(-1); const r = s.getBoundingClientRect(); return [r.top + scrollY, r.height]; });
  await p.evaluate((y) => scrollTo(0, y - 20), y0); await p.waitForTimeout(2000);
  await glide(p, y0 + Math.max(0, h - 680), 12000); await p.waitForTimeout(3000);
});
if (which === "docs") await rec("trade-docs.webm", 22, async (p) => {
  await p.goto(`${SITE}/trade.html`, { waitUntil: "domcontentloaded" }); await p.waitForSelector("#cases section h2", { timeout: 60000 }); await p.waitForTimeout(3000);
  // the latest evidence round that carries Countersign's memo, the port record and the signed documents
  const y = await p.evaluate(() => { const tds = [...document.querySelectorAll("td")].filter((t) => /Shipment report/.test(t.textContent)); const li = tds.at(-1)?.closest("li"); return li ? li.getBoundingClientRect().top + scrollY - 20 : 0; });
  await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(1500);
  await glide(p, y + 520, 15000); await p.waitForTimeout(3000);
});
await b.close();
