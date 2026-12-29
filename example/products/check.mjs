// Draws the example products in Chromium and checks them, both builds the same way:
//   npm run build:example && node example/products/check.mjs --product skerrow --out <dir> [--clip] [--print]
// Pictures of each step at 390 (and 1440 for Germane, 1280 for Cotterpin) in both themes; on every step axe (WCAG 2.2 AA),
// a 44px hit area per control, a visible focus ring per tab stop, a page title clear of what is drawn beside it, and no
// sideways scroll at 320. The Orrery build fails the
// run; the plain build, the control, is only reported. A page error or an empty page fails the run in either build.
// --print writes the pictures to the log as base64, to read a run by.
import { mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AxeBuilder } from "@axe-core/playwright";
import { chromium } from "@playwright/test";
import { createServer, preview } from "vite";

const arg = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`);
  return at < 0 ? fallback : (process.argv[at + 1] ?? true);
};
const product = arg("product"), out = arg("out", "products-out");
// The box itself: the kit names its two step buttons after it.
const seedlings = (page) => page.locator("input").and(page.getByLabel("Normal seedlings today"));
const press = (page, name, exact = false) => page.getByRole("button", { name, exact }).first().click();

// Each step runs on the page the last one left, and ends on the words that say it worked. The copy is the same in both
// builds, so the steps find things by their words.
const FLOWS = {
  skerrow: {
    theme: "dark",
    wide: 1280,
    steps: [
      ["crossings", async () => {}],
      ["cabin", async (p) => {
        await p.getByText("21:30 to 08:45").first().click();
        const h = p.getByLabel(/^Cabin H,/).first();
        if (!(await h.isChecked().catch(() => false))) await h.click({ force: true });
        await p.getByRole("button", { name: "Book cabin H" }).first().waitFor();
      }],
      ["confirm", async (p) => {
        await press(p, "Book cabin H");
        await p.getByRole("dialog", { name: "Book cabin H on Kittiwake?" }).waitFor();
      }],
      ["pass", async (p) => {
        await press(p, "Book for €92");
        await p.getByRole("heading", { name: "You are on the 21:30" }).waitFor();
      }],
    ],
  },
  germane: {
    theme: "light",
    wide: 1440,
    steps: [
      ["desk", async () => {}],
      ["count", async (p) => {
        await press(p, /^Count (next )?tray$/);
        await seedlings(p).waitFor();
      }],
      ["error", async (p) => {
        await seedlings(p).fill("44");
        await p.getByText(/more than the \d+ seeds? left/).first().waitFor();
      }],
      ["counted", async (p) => {
        await seedlings(p).fill("19");
        await press(p, /^Save/);
        await p.getByRole("heading", { name: "2 trays to count today" }).waitFor();
      }],
    ],
  },
  cotterpin: {
    theme: "light",
    wide: 1280,
    steps: [
      ["ruler", async () => {}],
      ["gears", async (p) => {
        await press(p, "About 1/16 inch");
        await p.getByRole("button", { name: "11 or more" }).waitFor();
      }],
      ["verdict", async (p) => {
        await press(p, "11 or more");
        await p.getByRole("button", { name: "Start the repair" }).waitFor();
      }],
      ["repair", async (p) => {
        await press(p, "Start the repair");
        await p.getByText("0 of 5").first().waitFor();
        await p.getByRole("checkbox", { name: /Shift to the smallest cog/ }).click();
        await p.getByText("1 of 5").first().waitFor();
      }],
    ],
  },
};
const flow = FLOWS[product], PORT = 4190 + Object.keys(FLOWS).indexOf(product);
if (!flow) throw new Error(`--product is one of ${Object.keys(FLOWS).join(", ")}`);

mkdirSync(join(out, "shots"), { recursive: true });
const browser = await chromium.launch();
const at = (build, theme, port = PORT) => `http://localhost:${port}/products.html?product=${product}&build=${build}&theme=${theme}`;
const findings = [];

const rendered = (page) => page.locator("#root > *").first().waitFor({ state: "attached" }).then(() => true, () => false);

// Each build once in development, where React's StrictMode runs every effect's cleanup straight after the effect. A cleanup
// that throws empties the page there at once; in the production build below only when that part of the page goes away.
const dev = await createServer({ root: "example", cacheDir: `../node_modules/.vite-${product}`, server: { port: PORT + 10, strictPort: true } });
await dev.listen();
for (const build of ["orrery", "plain"]) {
  const page = await browser.newPage();
  const note = (what) => findings.push({ build, width: 1280, theme: flow.theme, step: "development", kind: "error", what });
  page.on("pageerror", (e) => note(String(e)));
  await page.goto(at(build, flow.theme, PORT + 10), { timeout: 90000 });
  if (!(await rendered(page))) note("the page is empty");
  await page.waitForTimeout(500); // an error in an effect lands after the first paint
  await page.close();
}
await dev.close();

// After the development pass: preview() puts this process in production mode, which would build that pass on production React.
const server = await preview({ root: "example", preview: { port: PORT, strictPort: true } });

/** Every control a press can reach: 44px across, both ways through its middle, still hits it or its label. */
const smallTargets = (page) =>
  page.evaluate(() => {
    const seen = [], put = [...document.querySelectorAll("*")].filter((e) => e.scrollLeft || e.scrollTop || e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight).map((e) => [e, e.scrollLeft, e.scrollTop]);
    const modal = [...document.querySelectorAll('[role="dialog"], dialog[open]')].at(-1);
    for (const el of (modal ?? document).querySelectorAll('button, a[href], input, textarea, [role="tab"], [role="checkbox"], summary')) {
      if (el.disabled || el.getAttribute("aria-disabled") === "true" || el.closest("[inert]")) continue;
      if (!el.checkVisibility({ visibilityProperty: true }) || el.getClientRects().length === 0) continue;
      el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
      const r = el.getBoundingClientRect();
      if (r.width < 2) continue;
      const x = r.x + r.width / 2, y = r.y + r.height / 2;
      const own = (px, py) => {
        const hit = document.elementFromPoint(px, py);
        return hit === null || el.contains(hit) || hit.contains(el) && hit.closest("label") !== null || hit.closest("label")?.control === el || hit.closest("label")?.contains(el);
      };
      const reach = (dx, dy) => { let n = 0; while (n < 44 && own(x + dx * (n + 1), y + dy * (n + 1))) n++; return n; };
      const w = Math.max(r.width, el.closest("label")?.getBoundingClientRect().width ?? 0, reach(-1, 0) + reach(1, 0)), h = reach(0, -1) + reach(0, 1);
      if (w < 43 || h < 43) seen.push(`${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40) || el.tagName} ${Math.round(w)}x${h}`);
    }
    for (const [e, left, top] of put) e.scrollTo({ left, top, behavior: "instant" });
    return seen;
  });

/**
 * What the page's title, or the line under it, runs into. A title may lie on a picture, so a box that holds a whole line of
 * it is its ground; one whose edge or words cut through a line is not. An svg counts as its own box and its words,
 * and what has scrolled out of sight does not count.
 */
const titleHits = (page) =>
  page.evaluate(() => {
    scrollTo(0, 0);
    // The lines of an element's own words, each as tall as its line and no taller than the font's box.
    const lines = (el) => [...el.childNodes].filter((n) => n.nodeType === 3 && n.data.trim()).flatMap((n) => {
      const range = document.createRange();
      range.selectNodeContents(n);
      const tall = parseFloat(getComputedStyle(el).lineHeight) || Infinity;
      return [...range.getClientRects()].map((r) => {
        const cut = el.closest("svg") ? 0 : Math.max(0, (r.height - tall) / 2);
        return { left: r.left, right: r.right, top: r.top + cut, bottom: r.bottom - cut };
      });
    });
    const shows = (el) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true });
    const clear = (color) => /^transparent$|(,|\/) ?0\)$/.test(color);
    const painted = (el) => {
      const s = getComputedStyle(el), box = el.getBoundingClientRect();
      if (el.closest("svg") && el.closest("svg") !== el) return el.matches("text, tspan") ? lines(el) : [];
      const drawn = el.matches("svg, img, canvas, video") || !clear(s.backgroundColor) || s.backgroundImage !== "none" || ["Top", "Right", "Bottom", "Left"].some((e) => parseFloat(s[`border${e}Width`]) > 0 && s[`border${e}Style`] !== "none" && !clear(s[`border${e}Color`]));
      return [...(drawn ? [box] : []), ...lines(el)];
    };
    // What is left of a box once the boxes that scroll or clip it have cut it.
    const inSight = (el, { left, right, top, bottom }) => {
      for (let up = el; up; up = up.parentElement) {
        if (getComputedStyle(up).overflow === "visible" || up === document.body || up === document.documentElement) continue;
        const r = up.getBoundingClientRect();
        [left, right, top, bottom] = [Math.max(left, r.left), Math.min(right, r.right), Math.max(top, r.top), Math.min(bottom, r.bottom)];
      }
      return { left, right, top, bottom };
    };
    const modal = [...document.querySelectorAll('[role="dialog"], dialog[open]')].at(-1);
    const out = new Set(), root = modal ?? document.body, all = [...root.querySelectorAll("*")].filter(shows);
    for (const title of root.querySelectorAll("h1")) {
      if (!shows(title)) continue;
      const own = [title, title.nextElementSibling].filter((e) => e?.matches("h1, p"));
      for (const el of all) {
        if (own.some((o) => el.contains(o) || o.contains(el))) continue;
        for (const part of own) for (const l of [part, ...part.querySelectorAll("*")].flatMap(lines)) for (const b of painted(el).map((box) => inSight(el, box))) {
          const across = Math.min(l.right, b.right) - Math.max(l.left, b.left), down = Math.min(l.bottom, b.bottom) - Math.max(l.top, b.top);
          const under = b.left <= l.left + 1 && b.right >= l.right - 1 && b.top <= l.top + 1 && b.bottom >= l.bottom - 1;
          if (across > 1 && down > 1 && !under) out.add(`"${part.textContent.trim().slice(0, 40)}" and ${el.getAttribute("class")?.split(" ")[0] || el.tagName.toLowerCase()} "${el.textContent.trim().slice(0, 20)}"`);
        }
      }
    }
    return [...out];
  });

/** Tab stops with no ring drawn. */
async function ringless(page) {
  const bare = new Set(), stops = new Set();
  await page.bringToFront(); // axe leaves a page of its own in front
  await page.evaluate(() => document.activeElement?.blur?.());
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      el.dataset.stop ??= String(Math.random());
      const ring = (n) => { const s = n && getComputedStyle(n); return s && ((s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 1) || s.boxShadow !== "none"); };
      const wrap = el.parentElement;
      return { id: el.dataset.stop, name: (el.getAttribute("aria-label") ?? el.textContent ?? el.tagName).trim().slice(0, 40), ring: Boolean(ring(el) || ring(wrap) || ring(el.nextElementSibling)) };
    });
    if (!stop) {
      if (stops.size === 0 && i < 3) continue;
      break;
    }
    if (stops.has(stop.id)) break;
    stops.add(stop.id);
    if (!stop.ring) bare.add(stop.name);
  }
  if (stops.size === 0) bare.add("no tab stop was reached");
  return { stops: stops.size, bare: [...bare] };
}

for (const build of ["orrery", "plain"]) {
  for (const [width, height, theme] of [[390, 844, flow.theme], [flow.wide, 900, flow.theme], [390, 844, flow.theme === "dark" ? "light" : "dark"], [320, 1600, flow.theme]]) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: width < 500 ? 2 : 1, hasTouch: width < 500, reducedMotion: "reduce" });
    const page = await context.newPage();
    page.on("pageerror", (e) => findings.push({ build, width, theme, step: "page", kind: "error", what: String(e) }));
    page.setDefaultTimeout(8000);
    await page.goto(at(build, theme));
    await page.evaluate(() => document.fonts.ready);
    for (const [step, run] of flow.steps) {
      const note = (kind, list) => list.forEach((what) => findings.push({ build, width, theme, step, kind, what }));
      try {
        await run(page);
        if (!(await rendered(page))) findings.push({ build, width, theme, step, kind: "error", what: "the page is empty" });
      } catch (e) {
        note("flow", [String(e).split("\n")[0]]);
        await page.screenshot({ path: join(out, "shots", `${build}-${width}-${theme}-${step}-stuck.jpg`), type: "jpeg", quality: 60 });
        break;
      }
      await page.waitForTimeout(350);
      if (width !== 320) {
        const file = (more) => join(out, "shots", `${build}-${width}-${theme}-${step}${more}.jpg`);
        await page.screenshot({ path: file(""), type: "jpeg", quality: 82 });
        const tall = await page.evaluate(() => document.documentElement.scrollHeight > innerHeight + 40 && !document.querySelector('[role="dialog"], dialog[open]'));
        if (tall && theme === flow.theme) await page.screenshot({ path: file("-full"), type: "jpeg", quality: 75, fullPage: true });
      }
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (wide > 0) note("sideways", [`${wide}px past the window`]);
      const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      note("axe", axe.violations.flatMap((v) => v.nodes.slice(0, 4).map((n) => `${v.id} ${n.target.join(" ")}`)));
      note("title", await titleHits(page));
      note("target", await smallTargets(page));
      if (width === 390 && theme === flow.theme) {
        const keys = await ringless(page);
        note("focus", keys.bare);
        console.log(`KEYS ${build} ${step}: ${keys.stops} tab stops`);
      }
      await page.evaluate(() => scrollTo(0, 0));
    }
    await context.close();
  }
}

if (process.argv.includes("--clip")) {
  // One take of the Orrery build at reading speed, with motion on.
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, recordVideo: { dir: join(out, "clip"), size: { width: 780, height: 1688 } } });
  const page = await context.newPage();
  await page.goto(at("orrery", flow.theme));
  await page.waitForTimeout(1500);
  for (const [step, run] of flow.steps) {
    if (step === "error") continue;
    try {
      await run(page);
    } catch (e) {
      // What was filmed so far is kept, and the findings are still written.
      findings.push({ build: "orrery", width: 390, theme: flow.theme, step, kind: "clip", what: String(e).split("\n")[0] });
      break;
    }
    await page.waitForTimeout(1600);
  }
  await context.close();
  for (const f of readdirSync(join(out, "clip"))) renameSync(join(out, "clip", f), join(out, "clip", `${product}.webm`));
}
await browser.close();
await server.close();

writeFileSync(join(out, "findings.json"), JSON.stringify(findings, null, 1));
const uniq = new Map();
for (const f of findings) {
  const key = `${f.build} ${f.step} ${f.kind}: ${f.what}`;
  uniq.set(key, [...(uniq.get(key) ?? []), `${f.width} ${f.theme}`]);
}
for (const [key, where] of uniq) console.log(`FOUND ${key} (${where.join(", ")})`);
const count = (build) => findings.filter((f) => f.build === build).length;
console.log(`RESULT ${product}: Orrery ${count("orrery")} findings, plain ${count("plain")} findings`);
if (process.argv.includes("--print")) {
  for (const f of readdirSync(join(out, "shots"))) console.log(`FILE ${product}/${f} ${readFileSync(join(out, "shots", f)).toString("base64")}`);
  if (process.argv.includes("--clip")) {
    const clip = readFileSync(join(out, "clip", `${product}.webm`)).toString("base64");
    for (let i = 0; i < clip.length; i += 400_000) console.log(`PART ${product}/clip.webm ${i / 400_000} ${clip.slice(i, i + 400_000)}`);
  }
}
if (count("orrery") > 0 || findings.some((f) => f.kind === "error")) process.exitCode = 1;
