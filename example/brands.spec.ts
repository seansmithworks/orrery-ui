import { appendFileSync, readdirSync, readFileSync } from "node:fs";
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
 * Then what a hook can break and the scan can't see: the focus ring, read from the page's own pixels, stands at 3:1
 * against what is on both sides of it, whatever is filled; a page title of one long word scrolls no page sideways, and
 * an amount that is large stays whole and inside its box. Two buttons side by side go under each other where they don't
 * fit, and a label wider than a phone takes a second line, in every part that has a row for them.
 *
 * The first test plants one failure of each kind, so a green run means something. ORRERY_FONTS=1 loads the brands' real
 * faces from the web; without it their fallbacks are measured, as in every other spec.
 */

const BRANDS = readdirSync(join(import.meta.dirname, "../tokens/brands"));
const PAST: Record<string, Record<string, number>> = JSON.parse(readFileSync(join(import.meta.dirname, "figures-past.json"), "utf8"));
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

/** In-page: where the ring of what has focus is drawn, and how wide the brand's lines are; null when nothing draws one. */
function ringOf() {
  for (let el = document.activeElement; el && el !== document.body; el = el.parentElement) {
    const s = getComputedStyle(el);
    if (s.outlineStyle !== "solid") continue;
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, at: parseFloat(s.outlineOffset), wide: parseFloat(s.outlineWidth), line: parseFloat(s.getPropertyValue("--line-width")) };
  }
  return null;
}

/**
 * In-page: from a picture of the page, the sides on which a ring is not told from what is beside it. Halfway along each
 * side, where a corner's curve can't be read for it, one of the pixels next to the ring has to be at 3:1 against it,
 * inside and outside: 3 of them, or one past a line of the brand's, which is not a fill.
 */
async function ringFaults({ png, ring, scale }: { png: string; ring: NonNullable<ReturnType<typeof ringOf>>; scale: number }) {
  const canvas = document.createElement("canvas");
  const image = new Image();
  image.src = `data:image/png;base64,${png}`;
  await image.decode();
  canvas.width = image.width;
  canvas.height = image.height;
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(image, 0, 0);
  const pixel = (x: number, y: number) => [...g.getImageData(Math.floor(x * scale), Math.floor(y * scale), 1, 1).data].slice(0, 3);
  const light = (c: number[]) => {
    const [r, gr, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * gr + 0.0722 * b;
  };
  const ratio = (a: number[], b: number[]) => {
    const [x, y] = [light(a), light(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };
  const { left, top, right, bottom, at, wide, line } = ring;
  const [x, y] = [(left + right) / 2, (top + bottom) / 2];
  const sides: Record<string, (d: number) => number[]> = {
    left: (d) => pixel(left - d, y),
    right: (d) => pixel(right + d, y),
    top: (d) => pixel(x, top - d),
    bottom: (d) => pixel(x, bottom + d),
  };
  const out: string[] = [];
  for (const [side, read] of Object.entries(sides)) {
    const on = read(at + wide / 2);
    for (const [where, from, way] of [["inside", at, -1], ["outside", at + wide, 1]] as const) {
      const beside = Array.from({ length: Math.max(3, line + 1) }, (_, i) => read(from + way * (i + 0.5)));
      const best = Math.max(...beside.map((c) => ratio(on, c)));
      if (best < 3) out.push(`${side}, ${where}: ${beside[0]} beside ${on} is ${best.toFixed(1)}`);
    }
  }
  return out;
}

/** What is wrong with the ring of what has focus now. */
async function focusFaults(page: Page) {
  await page.evaluate(() => Promise.allSettled(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished)));
  // A popup finds its place after it opens: the ring has to be where the picture has it.
  let ring = await page.evaluate(ringOf), png = "";
  for (let i = 0; ring && i < 5; i++) {
    png = (await page.screenshot({ animations: "disabled", caret: "hide" })).toString("base64");
    const then = await page.evaluate(ringOf);
    if (JSON.stringify(then) === JSON.stringify(ring)) break;
    ring = then;
  }
  if (!ring) return ["no ring"];
  return page.evaluate(ringFaults, { png, ring, scale: await page.evaluate(() => devicePixelRatio) });
}

test("the ring check names a ring in the color of the fill it touches, and passes one with a gap", async ({ page }) => {
  const of = async (style: string) => {
    await page.setContent(`<body style="margin: 40px; background: #fff"><button style="width: 100px; height: 44px; border: 0; background: #06c; --line-width: 1px; ${style}">a</button>`);
    await page.locator("button").focus();
    return focusFaults(page);
  };
  expect(await of("outline: 2px solid #06c; outline-offset: 2px")).toEqual([]);
  expect((await of("outline: 2px solid #06c; outline-offset: 0"))[0]).toBe("left, inside: 0,102,204 beside 0,102,204 is 1.0");
  expect((await of("outline: 2px solid #ddd; outline-offset: 2px"))[0]).toMatch(/^left, outside: 255,255,255 beside 221,221,221 is 1\.\d$/);
  expect(await of("outline: none")).toEqual(["no ring"]);
});

test.describe("focus", () => {
  // Two pixels to each: a ring on a half pixel is still read.
  test.use({ deviceScaleFactor: 2 });
  for (const brand of BRANDS)
    test(`${brand}: the focus ring is read at 3:1 against both sides on every control, filled or not`, async ({ page, browserName }) => {
      test.setTimeout(240_000);
      await page.setViewportSize({ width: 900, height: 1500 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
      const bad: string[] = [];
      for (const theme of brand === "solar" ? ["dark"] : ["light", "dark"]) {
        await open(page, "controls", brand, theme);
        const say = (what: string, lines: string[]) => bad.push(...[...new Set(lines)].map((l) => `${theme} ${what}: ${l}`));
        // From the keyboard, so what takes focus next shows its ring.
        await page.keyboard.press(tab);
        const all = page.locator("a[href], button, input, textarea, [role=checkbox], [role=switch], [role=radio]");
        let read = 0;
        for (const el of await all.all()) {
          if (!(await el.isVisible())) continue;
          const name = await el.evaluate((e) => {
            (e as HTMLElement).focus();
            if (document.activeElement !== e || (e as HTMLButtonElement).disabled) return null;
            return `${e.className.split(" ")[0]} "${(e.getAttribute("aria-label") ?? e.textContent ?? "").trim().slice(0, 20)}"`;
          });
          if (!name) continue;
          read++;
          say(name, await focusFaults(page));
        }
        expect(read, "controls read").toBeGreaterThan(24);
        for (const [name, item] of [["Summary", ".orr-select__item"], ["More", ".orr-menu__item"]]) {
          await page.getByRole(name === "More" ? "button" : "combobox", { name }).focus();
          await page.keyboard.press("ArrowDown");
          await expect(page.locator(item).first()).toBeVisible();
          await page.keyboard.press("ArrowDown");
          await expect(page.locator(`${item}:focus-visible`)).toHaveCount(1);
          // It is drawn a moment after it opens; what is still wrong after a second is wrong.
          let lines = await focusFaults(page);
          for (let i = 0; lines.length && i < 10; i++) {
            await page.waitForTimeout(100);
            lines = await focusFaults(page);
          }
          say(`an item of ${name}`, lines);
          await page.keyboard.press("Escape");
          await expect(page.locator(item).first()).toBeHidden();
        }
      }
      expect(bad).toEqual([]);
    });
});

for (const brand of BRANDS)
  test(`${brand}: a page title of one long word stays on the page, and a large amount is whole and in its box`, async ({ page }) => {
    const bad: string[] = [];
    for (const title of ["Authentication", "Communications", "Internationalisation settings"]) {
      await open(page, `settings&title=${encodeURIComponent(title)}`, brand, brand === "solar" ? "dark" : "light");
      for (const width of [320, 360, 390, 480, 640, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        const { over, lines } = await page.evaluate(() => {
          const range = document.createRange();
          range.selectNodeContents(document.querySelector(".orr-pageheader__title")!.firstChild!);
          return { over: document.documentElement.scrollWidth - innerWidth, lines: new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size };
        });
        if (over > 0) bad.push(`${title} at ${width}: the page is ${over}px too wide`);
        // Fourteen letters are a common word, and are never cut in two.
        if (!title.includes(" ") && lines > 1) bad.push(`${title} at ${width}: on ${lines} lines`);
      }
    }
    for (const [amount, widths] of [["1248312.07", [320, 360, 390]], ["48312.07", [320, 1280]]] as const) {
      await open(page, `chat&amount=${amount}`, brand, brand === "solar" ? "dark" : "light");
      for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        // As narrow as three to a row at 1280.
        if (width === 1280) await page.addStyleTag({ content: ".orr-figure { width: 220px }" });
        const { past, lines } = await page.evaluate(() => {
          const range = document.createRange();
          range.selectNodeContents(document.querySelector(".orr-figure__value data")!);
          const box = document.querySelector(".orr-figure")!.getBoundingClientRect();
          return { past: range.getBoundingClientRect().right - box.right, lines: new Set([...range.getClientRects()].map((r) => Math.round(r.bottom))).size };
        });
        if (past > 0.5) bad.push(`${amount} at ${width}: ${past.toFixed(1)}px past its box`);
        if (lines > 1) bad.push(`${amount} at ${width}: on ${lines} lines`);
      }
    }
    expect(bad).toEqual([]);
  });

/** In-page, self-contained: numbers broken over lines or cut, words that leave the box that holds them, and a page too wide. */
function numberFaults([number, holder]: readonly [string, string]) {
  const out: string[] = [];
  const over = document.documentElement.scrollWidth - innerWidth;
  if (over > 0) out.push(`the page is ${over}px too wide`);
  for (const el of document.querySelectorAll<HTMLElement>(number)) {
    const range = document.createRange();
    range.selectNodeContents(el);
    const boxes = [...range.getClientRects()].filter((r) => r.width > 0);
    // Only the words' own lines: a sign beside or over them is a picture.
    const lines = new Set<number>();
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      range.selectNodeContents(walk.currentNode);
      for (const r of range.getClientRects()) if (r.width > 0) lines.add(Math.round(r.bottom / 4));
    }
    const box = el.closest(holder)!.getBoundingClientRect();
    const past = Math.max(box.left - Math.min(...boxes.map((r) => r.left)), Math.max(...boxes.map((r) => r.right)) - box.right);
    const where = `${el.textContent} (${el.closest("[aria-label]")?.getAttribute("aria-label") ?? el.closest("[data-size]")?.getAttribute("data-size")}${el.closest(".orr-card") ? ", in a card" : ""})`;
    if (lines.size > 1) out.push(`${where} is on ${lines.size} lines`);
    if (past > 0.5) out.push(`${where} is ${past.toFixed(1)}px past its box`);
  }
  return out;
}

/** What a browser that can't ask a container for its style draws: every rule under such a question is gone. */
function withoutStyleQueries() {
  let gone = 0;
  const walk = (holder: CSSStyleSheet | CSSGroupingRule) => {
    for (let i = holder.cssRules.length - 1; i >= 0; i--) {
      const rule = holder.cssRules[i];
      if (rule instanceof CSSContainerRule && /style\(/.test(rule.conditionText)) {
        holder.deleteRule(i);
        gone++;
      } else if ("cssRules" in rule) walk(rule as CSSGroupingRule);
    }
  };
  for (const sheet of document.styleSheets) walk(sheet);
  return gone;
}

for (const brand of BRANDS)
  test(`${brand}: an amount in any currency is on one line and in its row, and a long figure in its box, at 320`, async ({ page }) => {
    const theme = brand === "solar" ? "dark" : "light";
    await page.setViewportSize({ width: 320, height: 900 });
    await open(page, "amounts", brand, theme);
    expect(await page.locator(".orr-row__trailing").count()).toBeGreaterThan(150);
    expect(await page.evaluate(numberFaults, [".orr-row__trailing", ".orr-row"] as const)).toEqual([]);

    // In a list too narrow for any of them they still never break.
    await page.addStyleTag({ content: ".orr-rows { width: 150px }" });
    expect((await page.evaluate(numberFaults, [".orr-row__trailing", ".orr-row"] as const)).filter((fault) => / lines$/.test(fault))).toEqual([]);

    // A brand whose stat step is small draws its large figure at 44px, and one past a million is wider than this phone.
    await open(page, "figures", brand, theme);
    const fits = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--kit-figure-fit").trim() === "1");
    if (!fits) await open(page, "figures&size=m", brand, theme);
    const figures = () => page.evaluate(numberFaults, [".orr-figure__value > :first-child", ".orr-page > *"] as const);
    expect(await figures()).toEqual([]);
    await open(page, "figures", brand, theme);
    expect(await page.evaluate(withoutStyleQueries)).toBeGreaterThan(20);
    expect(await figures(), "in a browser with no style queries").toEqual([]);
  });

/** In-page, self-contained: buttons whose short label is on more than one line, figures wider than their box, and a page too wide. */
function squeezed() {
  const out: string[] = [];
  const over = document.documentElement.scrollWidth - innerWidth;
  if (over > 0) out.push(`the page is ${over}px too wide`);
  const lines = (el: Element) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return new Set([...range.getClientRects()].map((r) => Math.round(r.bottom))).size;
  };
  for (const el of document.querySelectorAll(".orr-button__label")) {
    const where = el.closest<HTMLElement>("[data-kind]")?.dataset.kind ?? "table";
    // A Card or a Callout squeezed beside a sentence is truly too narrow for two words in a line; for one it never is.
    const most = /card|callout/.test(where) ? el.textContent!.trim().split(/\s+/).length : 1;
    if (lines(el) > most) out.push(`${el.textContent} (${where}) is on ${lines(el)} lines`);
  }
  for (const holder of document.querySelectorAll<HTMLElement>("[data-figure]")) {
    const size = holder.querySelector<HTMLElement>("[data-size]")!.dataset.size;
    const edge = holder.dataset.figure === "fit" ? holder.closest(".orr-page")!.querySelector("[data-figure=bare]")! : holder;
    const right = Math.max(...[...holder.querySelectorAll(".orr-figure, .orr-figure *")].map((e) => e.getBoundingClientRect().right));
    const past = right - edge.getBoundingClientRect().right;
    if (past > 0.5) out.push(`${holder.querySelector(".orr-figure__value")!.textContent} (${size}, ${holder.dataset.figure}) is ${past.toFixed(1)}px past its box`);
  }
  return out;
}

for (const brand of BRANDS)
  test(`${brand}: a short button keeps to one line and a figure with a unit to its box, whatever is beside them, on a phone`, async ({ page }) => {
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 900 });
      // As above: a brand whose stat step is small draws its large figure at one step, and its widest leaves a phone's card.
      await open(page, "neighbors", brand, brand === "solar" ? "dark" : "light");
      const fits = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--kit-figure-fit").trim() === "1");
      if (!fits) await open(page, "neighbors&size=m", brand, brand === "solar" ? "dark" : "light");
      expect(await page.locator(".orr-button__label").count()).toBeGreaterThan(9);
      expect(await page.locator("[data-figure]").count()).toBe(fits ? 36 : 18);
      expect.soft(await page.evaluate(squeezed), `at ${width}`).toEqual([]);
    }
  });

/**
 * In-page, self-contained: buttons that leave their row, words that leave their button, and labels on two lines, or broken
 * inside a word, where the row has the room.
 */
function labelFaults() {
  const out: string[] = [];
  for (const el of document.querySelectorAll<HTMLElement>(".orr-button:not([data-icon])")) {
    const row = el.parentElement!, style = getComputedStyle(row), b = el.getBoundingClientRect(), r = row.getBoundingClientRect();
    const left = r.left + parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth), right = r.right - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth);
    const where = `"${el.textContent!.trim()}"${el.querySelector("svg") ? " with an icon" : ""} in ${row.classList[0]}${row.closest(".orr-callout") && row.closest(".orr-card") ? " in a card" : ""}`;
    const past = Math.max(b.right - right, left - b.left);
    if (past > 0.5) out.push(`${where} leaves its row by ${past.toFixed(1)}px`);
    const lines = new Set<number>(), range = document.createRange(), broken: string[] = [];
    let spill = 0;
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walk.nextNode())
      for (const word of walk.currentNode.textContent!.matchAll(/\S+/g)) {
        range.setStart(walk.currentNode, word.index);
        range.setEnd(walk.currentNode, word.index + word[0].length);
        const tops = [...range.getClientRects()].filter((q) => q.width > 0);
        for (const q of tops) {
          lines.add(Math.round(q.top / 6));
          spill = Math.max(spill, q.right - b.right, b.left - q.left);
        }
        if (new Set(tops.map((q) => Math.round(q.top / 6))).size > 1) broken.push(word[0]);
      }
    if (spill > 0.5) out.push(`${where} spills its button by ${spill.toFixed(1)}px`);
    if (broken.length) out.push(`${where} breaks inside ${broken}`);
    if (lines.size > 1) {
      const was = el.getAttribute("style");
      el.style.cssText += "; white-space: nowrap; max-width: none; width: max-content; flex: none; min-width: 0";
      const alone = el.getBoundingClientRect().width;
      if (was === null) el.removeAttribute("style");
      else el.setAttribute("style", was);
      if (alone <= right - left) out.push(`${where} is on ${lines.size} lines and would fit on one`);
    }
  }
  return out;
}

/** In-page, self-contained: how far each large figure's number and unit go past its box, by what it says. */
function figuresPast() {
  const out: Record<string, number> = {};
  for (const holder of document.querySelectorAll<HTMLElement>("[data-hero]")) {
    const range = document.createRange();
    range.selectNodeContents(holder.querySelector(".orr-figure__value")!);
    const past = Math.max(...[...range.getClientRects()].map((r) => r.right)) - holder.getBoundingClientRect().right;
    if (past > 0.5) out[`${holder.dataset.hero}${holder.closest(".orr-card") ? " card" : ""} ${range}`] = Math.ceil(past);
  }
  return out;
}

for (const brand of BRANDS)
  for (const font of ["", "Verdana"]) {
    const theme = brand === "solar" ? "dark" : "light";
    const face = font ? ` in ${font}` : process.env.ORRERY_FONTS ? " in its own face" : "";
    test(`${brand}${face}: a button of any length stays in its row on a phone, whole words and all`, async ({ page }) => {
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 900 });
        await page.emulateMedia({ reducedMotion: "reduce" });
        await open(page, "labels", brand, theme);
        if (font) await page.addStyleTag({ content: `* { font-family: ${font} !important }` });
        await expect(page.locator(".orr-toast .orr-button:not([data-icon])").first()).toBeVisible();
        expect(await page.locator(".orr-page .orr-button:not([data-icon])").count()).toBeGreaterThan(220);
        expect.soft(await page.evaluate(labelFaults), `at ${width}`).toEqual([]);
      }
    });
    // Orrery, Solar and Germane draw a large figure at one step, so the widest still leave a phone, as they did before the
    // brands had forms: figures-past.json is how far, measured on 0f10f00c. Nothing may go further. ORRERY_FONTS=1 loads the brands' own faces.
    test(`${brand}${face}: a large figure stays in its box on a phone`, async ({ page }) => {
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 900 });
        await open(page, "heroes", brand, theme);
        if (font) await page.addStyleTag({ content: `* { font-family: ${font} !important }` });
        await page.evaluate(() => document.fonts.ready);
        await expect(page.locator("[data-hero]")).toHaveCount(28);
        const past = await page.evaluate(figuresPast);
        if (process.env.RECORD_PAST) appendFileSync(process.env.RECORD_PAST, `${JSON.stringify([`${brand}${face} ${width}`, past])}\n`);
        const most: Record<string, number> = PAST[`${brand}${face} ${width}`] ?? {};
        expect.soft(Object.entries(past).filter(([what, px]) => px > (most[what] ?? 0)).map(([what, px]) => `${what}: ${px}px, not ${most[what] ?? 0}`), `at ${width}`).toEqual([]);
      }
    });
  }

test("a single word longer than a phone breaks inside its button, in every row for buttons", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  for (const brand of ["orrery", "riot"]) {
    await open(page, "actions&words=long", brand, "light");
    await page.evaluate(() => {
      for (const label of document.querySelectorAll(".orr-button__label")) label.textContent = "Donaudampfschifffahrtsgesellschaftskapit\u00e4n";
    });
    const { over, out } = await page.evaluate(buttonFaults);
    expect([over, ...out], brand).toEqual([0]);
  }
});

/** In-page, self-contained: buttons with words that leave the window or what holds them, lie on each other, or spill their label. */
function buttonFaults() {
  const out: string[] = [];
  const over = document.documentElement.scrollWidth - innerWidth;
  const all = [...document.querySelectorAll<HTMLElement>(".orr-button:not([data-icon])")].filter((el) => el.offsetWidth > 1);
  const box = (el: Element) => el.getBoundingClientRect();
  const name = (el: Element) => {
    const example = el.closest<HTMLElement>("[data-example]")?.dataset.example;
    return `${example ?? el.parentElement!.classList[0]} "${el.textContent!.trim().slice(0, 16)}"`;
  };
  for (const [i, el] of all.entries()) {
    const b = box(el);
    if (b.left < -0.5 || b.right > innerWidth + 0.5) out.push(`${name(el)} runs past the window by ${Math.round(Math.max(-b.left, b.right - innerWidth))}px`);
    // A part that scrolls sideways may hold more than it shows.
    let scrolls = false;
    for (let e = el.parentElement; e && !scrolls; e = e.parentElement) scrolls = /auto|scroll/.test(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth && e !== document.body && !e.matches(".orr-dialog, .orr-thread");
    if (scrolls) { out.splice(out.length - (b.left < -0.5 || b.right > innerWidth + 0.5 ? 1 : 0)); continue; }
    const holds = el.parentElement!, h = box(holds);
    if (h.width > 1 && getComputedStyle(holds).display !== "contents" && (b.left < h.left - 0.5 || b.right > h.right + 0.5)) out.push(`${name(el)} leaves ${holds.classList[0] ?? "its row"} by ${Math.round(Math.max(h.left - b.left, b.right - h.right))}px`);
    const words = document.createRange();
    words.selectNodeContents(el.querySelector(".orr-button__label") ?? el);
    const w = words.getBoundingClientRect();
    if (w.left < b.left || w.right > b.right || w.top < b.top - 0.5 || w.bottom > b.bottom + 0.5) out.push(`${name(el)} spills its label`);
    for (const other of all.slice(i + 1)) {
      if (other.parentElement !== el.parentElement) continue;
      const o = box(other);
      if (Math.min(b.right, o.right) - Math.max(b.left, o.left) > 0.5 && Math.min(b.bottom, o.bottom) - Math.max(b.top, o.top) > 0.5) out.push(`${name(el)} lies on ${name(other)}`);
    }
  }
  return { over, count: all.length, out };
}

for (const brand of BRANDS)
  for (const font of ["", "Verdana"])
    test(`${brand}${font && ` in ${font}`}: two buttons side by side stay whole and in the window at 320`, async ({ page }) => {
      test.setTimeout(120_000);
      const bad: string[] = [];
      await page.setViewportSize({ width: 320, height: 900 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      for (const screen of ["examples", ...["actions", "dialog", "sheet", "formdialog", "toast"].flatMap((s) => [s, `${s}&words=long`])]) {
        // As wide as any face a brand falls back to.
        await open(page, screen, brand, brand === "solar" ? "dark" : "light");
        if (font) await page.addStyleTag({ content: `* { font-family: ${font} !important }` });
        const buttons = page.locator(".orr-button:not([data-icon])");
        await expect(buttons.first()).toBeVisible();
        if (screen.startsWith("toast")) await expect(page.locator(".orr-toast .orr-button:not([data-icon])")).toHaveCount(2);
        const { over, count, out } = await page.evaluate(buttonFaults);
        expect(count, screen).toBeGreaterThan(1);
        // The examples hold parts that are wide for other reasons; what counts there is the buttons.
        if (over > 0 && screen !== "examples") bad.push(`${screen}: the page is ${over}px too wide`);
        bad.push(...out.map((o) => `${screen}: ${o}`));
      }
      expect(bad).toEqual([]);
    });
