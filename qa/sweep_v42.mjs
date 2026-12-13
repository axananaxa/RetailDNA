import { BASE, API, CHROME, SHOTS } from "./env.mjs";
// 8 widths × 3 languages × key routes: page overflow, text overflowing its card/box, clipped controls, console errors.
import { chromium } from "playwright-core";
const B = BASE;
const SIZES = [[375, 812], [390, 844], [768, 1024], [1280, 800], [1440, 900]];
const LANGS = ["ru", "kk", "en"];
const ROUTES = ["/", "/outlets", "/outlets/O2947", "/products", "/products/S37", "/forecast?outlet_id=O1900&sku_id=S35",
  "/recommendations?rep_id=R01", "/simulator?outlet_id=O2947&sku_ids=S37,S36,S38", "/risk", "/model", "/supervisors", "/supervisors/SV1"];
const b = await chromium.launch({ executablePath: CHROME, headless: true });
const problems = [];
let checked = 0;
for (const lang of LANGS) {
  for (const [w, h] of SIZES) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    await ctx.addInitScript((l) => { try { localStorage.setItem("retaildna.lang", l); } catch {} }, lang);
    const p = await ctx.newPage();
    const errs = [];
    p.on("pageerror", (e) => errs.push(String(e)));
    p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
    for (const r of ROUTES) {
      errs.length = 0;
      await p.goto(B + r, { waitUntil: "networkidle" });
      await p.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 15000 }).catch(() => {});
      await p.waitForTimeout(700);
      const issues = await p.evaluate(() => {
        const vw = window.innerWidth, out = [];
        const ox = document.documentElement.scrollWidth - vw;
        if (ox > 0) out.push(`page overflowX ${ox}px`);
        const inScroller = (el) => {
          for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
            const cs = getComputedStyle(a);
            if (cs.overflowX === "auto" || cs.overflowX === "scroll") return true;
          }
          return false;
        };
        // text leaves that stick out of their nearest card (rounded-xl) horizontally
        const main = document.querySelector("main");
        if (main) {
          const w = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
          let n;
          while ((n = w.nextNode())) {
            const t = n.textContent.trim();
            if (!t) continue;
            const el = n.parentElement;
            if (!el || el.closest(".sr-only,[aria-hidden='true'],svg") || inScroller(el)) continue;
            const cs = getComputedStyle(el);
            if (cs.textOverflow === "ellipsis" || cs.overflow === "hidden") continue;
            const card = el.closest(".rounded-xl, .rounded-lg");
            if (!card) continue;
            const range = document.createRange();
            range.selectNodeContents(n);
            const rr = range.getBoundingClientRect();
            const cr = card.getBoundingClientRect();
            if (rr.width && (rr.right > cr.right + 2 || rr.left < cr.left - 2)) out.push(`text outside box: «${t.slice(0, 40)}»`);
          }
        }
        document.querySelectorAll("button, a, [role=radio], [role=tab]").forEach((el) => {
          if (el.closest(".sr-only") || el.classList.contains("sr-only")) return;
          const cs = getComputedStyle(el), r = el.getBoundingClientRect();
          if (r.width === 0) return;
          if (el.textContent.trim() && el.scrollWidth > el.clientWidth + 1 && cs.textOverflow !== "ellipsis" && cs.overflowX !== "auto" && !inScroller(el)) out.push(`clipped control: «${el.textContent.trim().slice(0, 40)}»`);
        });
        return [...new Set(out)].slice(0, 6);
      });
      checked++;
      if (issues.length || errs.length) problems.push(`${lang} ${w}px ${r}: ${[...issues, ...errs.map((e) => "console: " + e.slice(0, 80))].join(" | ")}`);
    }
    await ctx.close();
  }
}
console.log(`checked ${checked} combinations (${LANGS.length} langs × ${SIZES.length} sizes × ${ROUTES.length} routes)`);
console.log(problems.length ? problems.join("\n") : "no problems");
await b.close();
