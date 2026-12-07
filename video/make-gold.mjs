// Gold Rush video clips: records public/gold-*.webm from the live page, each as long as its scene.
//   node make-trade.mjs vo gold   (voice-over, writes src-gold-scenes.json)
//   node make-gold.mjs            (clips)
//   npx remotion render src/index.jsx Gold out/gold.mp4 --codec h264
import { readFileSync, renameSync, mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PAGE = "https://takar-telegraph.vercel.app/goldrush.html";
const PAD = 0.8; // must match index.jsx
const scenes = Object.fromEntries(JSON.parse(readFileSync("src-gold-scenes.json", "utf8")).filter((s) => s.clip).map((s) => [s.clip, s]));

const glide = (p, from, to, ms) => p.evaluate(([a, z, ms]) => new Promise((done) => {
  const t0 = performance.now();
  const step = (t) => { const k = Math.min(1, (t - t0) / ms); const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; scrollTo(0, a + (z - a) * e); k < 1 ? requestAnimationFrame(step) : done(); };
  requestAnimationFrame(step);
}), [from, to, ms]);
// y of the dossier heading that starts with `text`
const at = (p, text) => p.evaluate((t) => { const h = [...document.querySelectorAll("#doc h3, #doc h2")].find((x) => x.innerText.startsWith(t)); return h ? Math.round(h.getBoundingClientRect().top + scrollY - 16) : 0; }, text);

// [first heading, last heading or "end"] panned over the scene
const PANS = { "gold-g03.webm": ["Gold production", "Why it stopped"], "gold-g04.webm": ["Gold price then and now", "Heritage-listed places"], "gold-g05.webm": ["Open questions", "end"] };

mkdirSync("rec", { recursive: true });
const b = await chromium.launch({ executablePath: CHROME, headless: true });
const rec = async (name, act) => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: "rec", size: { width: 1280, height: 720 } } });
  const p = await ctx.newPage();
  const ms = (scenes[name].voSec + PAD + 1.5) * 1000;
  const t0 = Date.now();
  await act(p, ms, () => { scenes[name].from = +((Date.now() - t0) / 1000).toFixed(2); });
  const v = p.video(); await ctx.close();
  renameSync(await v.path(), `public/${name}`);
  console.log(name, (ms / 1000).toFixed(1), "s, from", scenes[name].from);
};
for (const [name, [a, z]] of Object.entries(process.env.ONLY ? {} : PANS)) {
  await rec(name, async (p, ms, mark) => {
    await p.goto(PAGE + "#mount-morgan", { waitUntil: "networkidle" }); await p.waitForTimeout(3000);
    const y0 = await at(p, a), y1 = z === "end" ? await p.evaluate(() => document.body.scrollHeight - innerHeight) : await at(p, z);
    await p.evaluate((y) => scrollTo(0, y), y0); mark(); await p.waitForTimeout(1200);
    await glide(p, y0, Math.max(y0, y1), ms - 2700); await p.waitForTimeout(1500);
  });
}
await rec("gold-g06.webm", async (p, ms, mark) => {
  await p.goto(PAGE, { waitUntil: "networkidle" }); await p.waitForTimeout(3000);
  await p.evaluate(() => scrollTo(0, 0)); mark(); await p.waitForTimeout(1200);
  await p.locator("#mine").click(); await p.keyboard.type("Charters Towers", { delay: 90 });
  await p.keyboard.press("Enter"); await p.waitForTimeout(2500);
  const y = await p.evaluate(() => scrollY);
  await glide(p, y, y + 420, 1800); await p.waitForTimeout(Math.max(1500, ms - 8800));
});
await b.close();
import("node:fs").then(({ writeFileSync }) => {
  const all = JSON.parse(readFileSync("src-gold-scenes.json", "utf8")).map((s) => (s.clip && scenes[s.clip] ? { ...s, from: scenes[s.clip].from } : s));
  writeFileSync("src-gold-scenes.json", JSON.stringify(all, null, 2) + "\n");
});
