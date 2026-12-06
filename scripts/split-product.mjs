// Copies one product's files from this repo into its split repository (PugarHuda/takar-<product>), keeping
// relative paths so its tests run there. Only files tracked here are meant to be published.
//   node scripts/split-product.mjs . ../takar-trade-assurance trade-assurance
//   node scripts/split-product.mjs . ../takar-gold-rush gold-rush
// then, in the split repo: npm test, git add -A, commit, push. Keep its README (it is not overwritten).
import { cpSync, mkdirSync, writeFileSync, readFileSync, existsSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
const [src, dest, product] = process.argv.slice(2);
const SKIP = /(^|[\\/])(node_modules|target|\.anchor|test-ledger|out|cache|lib[\\/]forge-std)([\\/]|$)/;
const common = ["lib/telegraph.mjs", "lib/x402.mjs", "lib/second.mjs", "lib/praman.mjs", "LICENSE"];
const sets = {
  "trade-assurance": [...common, "lib/trade.mjs", "lib/trade.test.mjs", "lib/countersign.mjs", "scripts/trade-assurance.mjs", "scripts/case-file.mjs", "scripts/keeper.mjs",
    "onchain/src/TakarSettle.sol", "onchain/src/TakarSettle3.sol", "onchain/src/TakarSettle4.sol", "onchain/src/TakarSettle5.sol", "onchain/src/TakarSettle6.sol",
    "onchain/test/TakarSettle3.t.sol", "onchain/test/TakarSettle4.t.sol", "onchain/test/TakarSettle5.t.sol", "onchain/test/TakarSettle6.t.sol", "onchain/foundry.toml",
    "onchain/TakarSettle4.artifact.json", "onchain/TakarSettle5.artifact.json", "onchain/TakarSettle6.artifact.json",
    "solana", "receipts/trade-assurance", "receipts/countersign", "trade.html", "site.css", ".github/workflows/keeper.yml"],
  "gold-rush": [...common, "lib/dossier.mjs", "lib/dossier.test.mjs", "lib/tenure.mjs", "lib/trove.mjs", "lib/nativetitle.mjs", "lib/heritage.mjs", "lib/landcheck.mjs", "lib/provenance.mjs",
    "lib/goldrush.mjs", "lib/numeric.mjs", "lib/sign.mjs", "lib/trade.mjs", "scripts/dossier-run.mjs", "scripts/controller-run.mjs", "dossiers", "goldrush.html", "site.css"],
};
const tests = { "trade-assurance": "node lib/trade.test.mjs", "gold-rush": "node lib/dossier.test.mjs" };
for (const f of sets[product]) {
  const from = join(src, f);
  if (!existsSync(from)) { console.log("missing", f); continue; }
  mkdirSync(dirname(join(dest, f)), { recursive: true });
  cpSync(from, join(dest, f), { recursive: true, filter: (p) => !SKIP.test(p.slice(src.length)) });
}
// gold rush: signed dossier receipts and controller files
if (product === "gold-rush") for (const k of ["dossier", "controller", "events"]) for (const m of ["brilliant-lode", "croydon-king", "golden-plateau", "kidston", "mount-coolon", "mount-leyshon", "mount-morgan", "ravenswood", "tyrconnel"]) {
  const f = `receipts/${k}-${m}.json`; if (existsSync(join(src, f))) { mkdirSync(join(dest, "receipts"), { recursive: true }); cpSync(join(src, f), join(dest, f)); }
}
const pkg = JSON.parse(readFileSync(join(src, "package.json"), "utf8"));
writeFileSync(join(dest, "package.json"), JSON.stringify({ name: `takar-${product}`, version: "1.0.0", private: true, type: "module", license: "MIT",
  description: `Takar ${product}: split out of https://github.com/PugarHuda/takar`, scripts: { test: tests[product] }, dependencies: { ethers: pkg.dependencies.ethers } }, null, 2) + "\n");
writeFileSync(join(dest, ".gitignore"), "node_modules/\n.env\nonchain/lib/\nonchain/out/\nonchain/cache/\nsolana/target/\nsolana/node_modules/\n");
console.log("done", dest);
