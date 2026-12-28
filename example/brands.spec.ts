import { readdirSync } from "node:fs";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";

/**
 * brands.spec.ts: a brand may change how tall a control is, how large text is and how a part is composed (the kit hooks,
 * tokens/base/kit.tokens.json), so what holds in one brand need not hold in the next. Three screens of real kit parts,
 * one markup (brands.html), in every brand folder and mode, on a phone and a desktop: nothing runs past the side, no
 * text is cut or lies on other text, every control answers over --hit-target-min, no two such areas overlap, and axe
 * finds nothing.
 *
 * The first test plants one failure of each kind, so a green run means something. ORRERY_FONTS=1 loads the brands' real
 * faces from the web; without it their fallbacks are measured, as in every other spec.
 */

const BRANDS = readdirSync(join(import.meta.dirname, "../tokens/brands"));
const SCREENS = ["chat", "data", "settings"];
const WIDTHS = [360, 390, 1280];
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** In-page, self-contained: what is wrong with how the page is laid out, one line each. */
function scan() {
  const out: string[] = [];
  const say = (el: Element) =>
    `${el.tagName.toLowerCase()}.${el.classList[0] ?? ""} "${(el.textContent ?? "").trim().slice(0, 30)}"`;
  const over = document.documentElement.scrollWidth - innerWidth;
  if (over > 0) out.push(`sideways: the page is ${over}px too wide`);

  const drawn = (el: Element) => {
    for (let e: Element | null = el; e; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.visibility === "hidden" || s.display === "none" || s.opacity === "0") return false;
      if (s.clipPath !== "none" || (s.position === "absolute" && e.clientWidth <= 1)) return false;
      if (s.overflowX !== "visible" && (e.clientWidth <= 1 || e.clientHeight <= 1)) return false;
    }
    return true;
  };
  // What scrolls sideways is not cut, and what sticks may lie over what scrolls under it.
  const up = (el: Element, is: (s: CSSStyleDeclaration) => boolean) => {
    for (let e: Element | null = el; e; e = e.parentElement) if (is(getComputedStyle(e))) return e;
    return null;
  };
  const texts: { el: Element; layer: Element | null; box: DOMRect }[] = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const el = n.parentElement!;
    if (!n.textContent!.trim() || !drawn(el)) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    const scrolls = up(el, (s) => /auto|scroll/.test(s.overflowX));
    const layer = up(el, (s) => /sticky|fixed/.test(s.position));
    const clips = up(el, (s) => /hidden|clip/.test(s.overflowX));
    for (const box of range.getClientRects()) {
      if (box.width < 1) continue;
      const edge = clips && !scrolls ? clips.getBoundingClientRect() : null;
      if (!scrolls && (box.left < -0.5 || box.right > innerWidth + 0.5)) out.push(`cut: ${say(el)} runs past the window`);
      else if (edge && (box.left < edge.left - 1 || box.right > edge.right + 1)) out.push(`cut: ${say(el)} is cut by ${clips!.classList[0]}`);
      texts.push({ el, layer, box });
    }
  }
  // Half a line is more than ascenders and descenders ever share.
  for (const [i, a] of texts.entries())
    for (const b of texts.slice(i + 1)) {
      if (a.el === b.el || a.layer !== b.layer) continue;
      const w = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
      const h = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
      if (w > 1 && h > Math.min(a.box.height, b.box.height) / 2) out.push(`overlap: ${say(a.el)} and ${say(b.el)}`);
    }
  return out;
}

/** In-page: every control's press area reaches `min` each way, alone, and shares none of it with a neighbor's. */
function scanHits() {
  const min = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--hit-target-min"));
  const out: string[] = [];
  const controls = [
    ...document.querySelectorAll<HTMLElement>("button, input, textarea, [role=tab], [role=combobox], [role=switch], [role=radio]"),
  ].filter((el) => el.offsetWidth > 1 && el.offsetHeight > 1 && getComputedStyle(el).opacity !== "0");
  const alone = document.createElement("style");
  alone.textContent = "* { pointer-events: none !important } [data-alone] { pointer-events: auto !important }";
  document.head.append(alone);
  const name = (el: HTMLElement) => `${el.classList[0]} "${(el.ariaLabel ?? el.textContent ?? "").trim().slice(0, 20)}"`;
  // Where each stands, before any is scrolled to; then how far past its drawing it answers, each way, along its middle.
  // An area may lean to one side, as an answer's first action does, so what counts is how much there is in all.
  const boxes = controls.map((el) => el.getBoundingClientRect()).map((r) => ({ left: r.left, right: r.right, top: r.top + scrollY, bottom: r.bottom + scrollY }));
  const areas = controls.map((el, i) => {
    el.scrollIntoView({ block: "center", inline: "center" });
    el.toggleAttribute("data-alone", true);
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const past = (from: number, to: (d: number) => [number, number]) => {
      let d = 0;
      for (; d < min; d += 0.5) {
        const at = document.elementFromPoint(...to(from + d));
        if (at !== el && !el.contains(at)) break;
      }
      return d;
    };
    const reach = {
      left: past(0.25, (d) => [r.left - d, y]), right: past(0.25, (d) => [r.right + d, y]),
      top: past(0.25, (d) => [x, r.top - d]), bottom: past(0.25, (d) => [x, r.bottom + d]),
    };
    el.removeAttribute("data-alone");
    const w = r.width + reach.left + reach.right, h = r.height + reach.top + reach.bottom;
    if (w < min - 1 || h < min - 1) out.push(`press: ${name(el)}, ${Math.round(r.width)} by ${Math.round(r.height)}, answers over ${Math.round(w)} by ${Math.round(h)}, less than ${min}px`);
    const b = boxes[i];
    return { el, left: b.left - reach.left, right: b.right + reach.right, top: b.top - reach.top, bottom: b.bottom + reach.bottom };
  });
  alone.remove();
  scrollTo(0, 0);
  for (const [i, a] of areas.entries())
    for (const b of areas.slice(i + 1)) {
      if (a.el.contains(b.el) || b.el.contains(a.el) || a.el.closest("form") !== b.el.closest("form")) continue;
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      // An answer's last button and the copy action under it share 2px of nothing drawn in every brand, Orrery too, and
      // did before a brand could change a height. A brand must not make it more. Read in half pixels, that is up to 3.
      if (w > 3 && h > 3) out.push(`press: ${name(a.el)} and ${name(b.el)} share ${w.toFixed(1)} by ${h.toFixed(1)}px`);
    }
  return out;
}

async function open(page: Page, screen: string, brand: string, theme: string) {
  if (!process.env.ORRERY_FONTS)
    await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.fulfill({ contentType: "text/css", body: "" }));
  await page.goto(`/brands.html?screen=${screen}&brand=${brand}&theme=${theme}`);
  await expect(page.locator("main").first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

test("the checks name a page too wide, cut text, text on text, a small press area and two that overlap", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.setContent(`<style>:root { --hit-target-min: 44px } body { margin: 0 } button { padding: 0; border: 0 }</style>
    <div style="width: 420px">wide</div>
    <div class="clip" style="width: 40px; overflow: hidden; white-space: nowrap"><span>far too long for it</span></div>
    <p style="margin: 0">under</p><p style="margin: -18px 0 60px">over</p>
    <button class="small" style="width: 30px; height: 30px">a</button>
    <div style="margin-top: 60px"><button class="one" style="width: 60px; height: 44px">b</button><button class="two" style="width: 60px; height: 44px; margin-left: -10px">c</button></div>`);
  const text = await page.evaluate(scan);
  for (const kind of ["sideways: the page is 30px too wide", 'cut: span. "far too long for it" is cut by clip', 'overlap: p. "under" and p. "over"'])
    expect(text).toContain(kind);
  const hits = await page.evaluate(scanHits);
  expect(hits[0]).toMatch(/^press: small "a", 30 by 30, answers over 3\d by 3\d, less than 44px$/);
  expect(hits.some((l) => l.startsWith('press: one "b" and two "c" share'))).toBe(true);
});

for (const brand of BRANDS)
  test(`${brand}: nothing cut, sideways or overlapping, whole press areas, and axe is clean`, async ({ page }) => {
    test.setTimeout(240_000);
    const bad: string[] = [];
    for (const theme of brand === "solar" ? ["dark"] : ["light", "dark"])
      for (const screen of SCREENS) {
        await page.setViewportSize({ width: 390, height: 900 });
        await open(page, screen, brand, theme);
        for (const width of WIDTHS) {
          const at = `${screen} ${theme} ${width}`;
          await page.setViewportSize({ width, height: 900 });
          await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
          const lines = [...(await page.evaluate(scan)), ...(await page.evaluate(scanHits))];
          if (width !== 360) {
            const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
            lines.push(...violations.flatMap((v) => v.nodes.map((n) => `axe: ${v.id} ${n.target.join(" ")}`)));
          }
          bad.push(...new Set(lines.map((l) => `${at}: ${l}`)));
        }
      }
    expect(bad).toEqual([]);
  });
