// Property-based fuzzing (fast-check): random inputs against the functions that sit between
// untrusted text and a page or a ranking.  node lib/fuzz.test.js
import fc from "fast-check";
import { stripTags, dropElements } from "./text.mjs";
import { wilson, badgeText } from "./reputation.mjs";
import { badge } from "./minerreport.mjs";

const html = fc.stringMatching(/^[<>a-z\/ "'=&;!-]{0,80}$/);
const runs = { numRuns: 2000 };

// Scraped HTML: whatever comes in, no tag delimiter survives stripping.
fc.assert(fc.property(fc.oneof(fc.string(), html), (s) => !/[<>]/.test(stripTags(s)) && !/[<>]/.test(stripTags(dropElements(s)))), runs);
// A README badge built from a miner's record and a caller's intent never carries raw markup.
fc.assert(fc.property(fc.oneof(fc.string(), html), fc.nat(500), fc.nat(500), (intent, right, wrong) => {
  const b = badgeText({ right, wrong, status: "ok" }, intent);
  const svg = badge(b.label, b.value, b.ok);
  return !svg.includes("<script") && (svg.match(/</g) ?? []).length === (badge("x", "y", true).match(/</g) ?? []).length;
}), runs);
// The ranking score is a probability bound: within [0, 1] and never above the observed rate.
fc.assert(fc.property(fc.nat(10_000), fc.nat(10_000), (a, b) => {
  const n = a + b, w = wilson(a, n);
  return w >= 0 && w <= 1 && (n === 0 || w <= a / n + 1e-12);
}), runs);
console.log("fuzz: 3 properties x 2000 runs ok");
