// Scrollable tables and code blocks must be reachable by keyboard (WCAG 2.1.1, axe scrollable-region-focusable).
// Tables are rendered after load, so this re-checks whenever the page changes.
(() => {
  const mark = () => document.querySelectorAll("pre, .wrap, .scroll").forEach((e) => {
    if (e.hasAttribute("tabindex") || e.scrollWidth <= e.clientWidth + 1) return;
    e.tabIndex = 0;
    e.setAttribute("role", "region");
    if (!e.hasAttribute("aria-label")) e.setAttribute("aria-label", (e.closest("section")?.querySelector("h2,h3")?.textContent || "Scrollable content").trim().slice(0, 80));
  });
  let t;
  new MutationObserver(() => { clearTimeout(t); t = setTimeout(mark, 200); }).observe(document.documentElement, { childList: true, subtree: true });
  addEventListener("resize", mark);
  addEventListener("load", mark);
})();
