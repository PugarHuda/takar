// Remove markup until nothing changes, then any stray angle bracket, so no tag survives in text that is
// shown or returned elsewhere (CodeQL js/incomplete-multi-character-sanitization).
export function stripTags(t, sep = " ") {
  let prev;
  t = String(t ?? "");
  do { prev = t; t = t.replace(/<[^>]*>/g, sep); } while (t !== prev);
  return t.replace(/[<>]/g, sep);
}

// Remove whole elements (e.g. footnote markers, inline styles) until nothing changes.
export function dropElements(t) {
  const re = /<(sup|style)\b[^>]*>[\s\S]*?<\/\1>/gi;
  let prev;
  t = String(t ?? "");
  do { prev = t; t = t.replace(re, ""); } while (t !== prev);
  return t;
}
