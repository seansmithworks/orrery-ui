#!/usr/bin/env node
// Check a screen as it is drawn, in any app: node <orrery-ui>/scripts/check-app.mjs <address> [...]
// It loads each address on a phone and a desktop, says what is wrong in plain words and saves pictures with each problem
// marked. It clicks nothing (--open: menus, dialogs and disclosures, on this computer only), sends no form, and once the
// page has loaded lets nothing but plain GET requests out. Exit 0: nothing to fix. 1: something to fix. 2: not checked.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { exitCode, group, isLocalAddress, parseArgs, textReport } from "./check-app/report.mjs";
import { mark } from "./check-app/picture.mjs";

const REPO = fileURLToPath(new URL("..", import.meta.url)).replace(/\/$/, "");
const CHECKS = path.join(REPO, "artifact/check");
const script = (file) => fs.readFileSync(file, "utf8");

const PHONE = 600; // narrower than this is a phone
const TALLEST = { phone: 3600, desktop: 4000 }; // CSS pixels: a picture past this is too long to read
const TAB_STOPS = 30;
const OPENINGS = 12;

/** The app's own copy first, then Orrery's. */
function resolved(name) {
  const tries = [path.join(process.cwd(), "package.json"), path.join(REPO, "package.json")];
  return tries.flatMap((from) => {
    try {
      return [createRequire(from).resolve(name)];
    } catch {
      return [];
    }
  });
}

const INSTALL = `cd "${REPO}" && npm install && npx playwright install chromium`;

async function launchBrowser() {
  const files = [process.env.ORRERY_PLAYWRIGHT && path.resolve(process.env.ORRERY_PLAYWRIGHT), ...["playwright", "@playwright/test", "playwright-core"].flatMap(resolved)].filter(Boolean);
  const found = [];
  for (const file of files) {
    try {
      const module = createRequire(import.meta.url)(file);
      const chromium = module.chromium || module.default?.chromium;
      if (!chromium) continue;
      found.push(file);
      return await chromium.launch();
    } catch {
      /* no browser for this copy: try the next */
    }
  }
  throw new Error(
    found.length
      ? `Playwright is here but its browser is not, so nothing was checked. Run this, then run check-app again:\n  cd "${found[0].slice(0, found[0].indexOf(`${path.sep}node_modules${path.sep}`)) || REPO}" && npx playwright install chromium`
      : `There is no browser to draw the page with, so nothing was checked. Run this, then run check-app again:\n  ${INSTALL}`,
  );
}

function axeSource() {
  const file = resolved("axe-core")[0];
  if (!file) throw new Error(`The accessibility rules (axe-core) are not installed, so nothing was checked. Run this, then run check-app again:\n  ${INSTALL}`);
  return script(path.join(path.dirname(file), "axe.min.js"));
}

const toUrl = (target) =>
  /^(https?|file):/i.test(target) ? target : /^(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/.test(target) ? `http://${target}` : pathToFileURL(path.resolve(target.replace(/^~/, os.homedir()))).href;

/** Run before the page's own scripts: a form is never sent and no window is opened, whatever the page does. */
function holdBack() {
  addEventListener("submit", (e) => e.preventDefault(), true);
  HTMLFormElement.prototype.submit = () => {};
  window.open = () => null;
  window.print = () => {};
  // Which things the page listens for a click on: a link with a listener may well do something.
  const listens = (globalThis.checkAppListens = new WeakSet());
  const add = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (type, ...rest) {
    if (type === "click" && this) listens.add(this);
    return add.call(this || window, type, ...rest);
  };
}

/** What the drawn page is, when it is not the screen that was asked for. */
function notTheScreen({ asked }) {
  const squash = (s) => (s || "").replace(/\s+/g, " ").trim();
  const overlay = document.querySelector("vite-error-overlay");
  if (overlay) return { kind: "error", why: `the dev server shows an error screen: "${squash(overlay.shadowRoot?.querySelector(".message-body, .message")?.textContent).slice(0, 160)}"` };
  const next = document.querySelector("nextjs-portal")?.shadowRoot?.querySelector("[data-nextjs-dialog], [data-nextjs-dialog-overlay]");
  if (next) return { kind: "error", why: `the app shows an error screen: "${squash(next.textContent).slice(0, 160)}"` };
  const text = squash(document.body?.innerText);
  const shown = (e) => !e.checkVisibility || e.checkVisibility({ visibilityProperty: true });
  if (!text && ![...(document.body?.querySelectorAll("img, svg, canvas, video, iframe, input:not([type=hidden]), select, textarea, button") ?? [])].some(shown)) return { kind: "blank", why: "nothing is drawn on the page" };
  const words = text.split(" ").length;
  if (words < 60 && /application error|unhandled (runtime )?error|something went wrong|internal server error|unexpected application error|failed to compile|this page (could not|couldn['’]t) be found|page not found|^404\b/i.test(text))
    return { kind: "error", why: `the page is an error screen: "${text.slice(0, 160)}"` };
  const SIGN = /\b(sign|log)[ -]?in\b/i;
  const heads = squash([...document.querySelectorAll("h1, h2, h3, button, [type=submit]")].filter(shown).map((e) => e.textContent || e.value).join(" . "));
  const password = [...document.querySelectorAll("input[type=password]")].some(shown);
  const wall = (password && SIGN.test(`${heads} ${document.title}`) && words < 120) || (words < 60 && /(sign|log)[ -]?in (to|required)|please (sign|log)[ -]?in/i.test(text));
  const meant = /log-?in|sign-?in|sign-?up|register|auth|password/i;
  const to = new URL(location.href), from = new URL(asked);
  const sent = meant.test(to.pathname) && !meant.test(from.pathname) && to.href !== from.href;
  if (sent || (wall && !meant.test(from.pathname + from.hash)))
    return { kind: "wall", why: `the page asks you to sign in${sent ? ` (it went to ${to.pathname})` : ""}, so the screen behind it was not checked. If the sign-in screen is what you made, give its own address, such as /login.` };
  return null;
}

/** How light the page's ground is, 0 to 1, sampled across the window. */
function lightness() {
  const lum = (c) => {
    const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    probe.fillStyle = c;
    probe.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
    return a < 128 ? null : (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  };
  const at = [];
  for (const x of [0.05, 0.5, 0.95])
    for (const y of [0.05, 0.5, 0.95]) {
      let value = null;
      for (let e = document.elementFromPoint(innerWidth * x, innerHeight * y); e && value === null; e = e.parentElement) value = lum(getComputedStyle(e).backgroundColor);
      at.push(value ?? (getComputedStyle(document.documentElement).colorScheme === "dark" ? 0.07 : 1));
    }
  return at.reduce((a, b) => a + b, 0) / at.length;
}

/** Load the page and let it settle: scripts run, what appears on scroll has appeared, and short animations are over. */
async function load(page, url) {
  let response;
  try {
    response = await page.goto(url, { waitUntil: "load", timeout: 30_000 });
  } catch (e) {
    throw new Error(/ERR_CONNECTION_REFUSED/.test(e.message) ? `nothing answers at ${url}. Is the app running?` : `the page did not load: ${e.message.split("\n")[0].replace(/^page\.goto: /, "")}`);
  }
  if (response && !response.ok() && response.status() !== 304) throw new Error(`the server answered ${response.status()} for ${url}`);
  await page.waitForLoadState("networkidle", { timeout: 3000 }).catch(() => {});
  await page.waitForFunction(() => !!document.body?.innerText.trim() || !!document.querySelector("img, canvas, video, svg"), null, { timeout: 4000 }).catch(() => {});
  await page.evaluate(async (tallest) => {
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));
    await document.fonts?.ready;
    for (let y = 0; y < Math.min(document.documentElement.scrollHeight, tallest); y += innerHeight) {
      scrollTo({ top: y, behavior: "instant" });
      await wait(60);
    }
    scrollTo({ top: 0, behavior: "instant" });
    await wait(300);
    await Promise.race([Promise.allSettled(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished)), wait(1500)]);
  }, TALLEST.desktop);
}

async function inject(page, axe) {
  for (const source of [script(path.join(CHECKS, "screen.js")), script(path.join(CHECKS, "crowding.js")), script(path.join(REPO, "scripts/check-app/in-page.js"))])
    await page.evaluate(source);
  await page.evaluate(axe);
}

/** Every finding on the page as it is now. */
async function collect(page, phone) {
  const screen = await page.evaluate(() => globalThis.checkApp.screen(true));
  // Cut off without scrolling is a phone's trouble: across a wide window it is a carousel.
  const kept = screen.filter((f) => phone || f.rule !== "sideways-scroll" || /^the page scrolls sideways/.test(f.data.detail));
  return [...kept, ...(await page.evaluate(() => globalThis.checkApp.axe())), ...(phone ? await page.evaluate(() => globalThis.checkApp.viewport()) : [])];
}

/** Tab through the page and compare the window with and without the focus: when not one pixel differs, nothing shows it. */
async function focusFindings(page) {
  const found = [];
  const picture = () => page.screenshot({ animations: "disabled", caret: "hide" });
  await page.evaluate(() => (document.activeElement?.blur(), scrollTo({ top: 0, behavior: "instant" })));
  // Tabbing scrolls the boxes it goes into: where each stood is put back before the picture is taken.
  await page.evaluate(() => (globalThis.checkAppScrolled = [...document.querySelectorAll("body *")].filter((e) => e.scrollHeight > e.clientHeight || e.scrollWidth > e.clientWidth).map((e) => [e, e.scrollLeft, e.scrollTop])));
  const stops = new Set();
  for (let i = 0; i < TAB_STOPS; i++) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const e = document.activeElement;
      if (!e || e === document.body || e === document.documentElement) return null;
      const r = e.getBoundingClientRect();
      const over = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      // Judged only where it can be seen: not hidden away, covered by something else, or a frame's own business.
      const seen = !/^(iframe|video|audio|object|embed)$/.test(e.localName) && !e.shadowRoot && r.width > 4 && r.height > 4 && r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth && !!over && (e.contains(over) || over.contains(e));
      const typing = e.matches("textarea, [contenteditable=true], input:not([type=checkbox], [type=radio], [type=button], [type=submit], [type=reset], [type=range], [type=color], [type=file])");
      return { id: globalThis.checkApp.hold(e), seen, typing, x: scrollX, y: scrollY };
    });
    if (!stop || stops.has(stop.id)) break;
    stops.add(stop.id);
    if (!stop.seen) continue;
    await page.waitForTimeout(30);
    const focused = await picture();
    await page.evaluate(({ x, y }) => (document.activeElement.blur(), scrollTo({ left: x, top: y, behavior: "instant" })), stop);
    await page.waitForTimeout(30);
    const ringed = () => page.evaluate((id) => ((s) => s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0)(getComputedStyle(globalThis.checkApp.el(id))), stop.id);
    // One drawn with a ring when it has no focus can't show a new one, and a page of examples draws them that way: not judged.
    if (focused.equals(await picture()) && !(await ringed()))
      found.push(await page.evaluate(({ id, typing }) => ({ rule: "no-focus", data: { typing }, el: id, thing: globalThis.checkApp.describe(globalThis.checkApp.el(id)) }), stop));
    // Back where it was, so that the next Tab goes on from here.
    await page.evaluate((id) => globalThis.checkApp.el(id).focus({ preventScroll: true }), stop.id);
  }
  await page.evaluate(() => {
    document.activeElement?.blur();
    for (const [e, left, top] of globalThis.checkAppScrolled) e.scrollTo({ left, top, behavior: "instant" });
    scrollTo({ top: 0, behavior: "instant" });
  });
  return found;
}

/** The part of the page that a picture shows: the window's width, or up to twice that when the page runs off to the side. */
async function shoot(page, view) {
  const size = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight }));
  const width = Math.min(Math.max(view.width, size.width), view.width * 2);
  const height = Math.min(Math.max(size.height, 200), TALLEST[view.phone ? "phone" : "desktop"]);
  const shot = await page.screenshot({ fullPage: true, clip: { x: 0, y: 0, width, height }, animations: "disabled" });
  return { shot, width, height, cut: size.height > height };
}

/** Findings with where each one is now. */
async function placed(page, findings, view) {
  const rects = await page.evaluate((ids) => globalThis.checkApp.rects(ids), findings.map((f) => f.el));
  return findings.map(({ el, ...f }, i) => ({ ...f, view, rect: rects[i] }));
}

/** Menus, dialogs and disclosures, one at a time: what each one shows is checked too. */
async function openings(page, url, view, axe, lock) {
  const triggers = () =>
    page.evaluateHandle(() =>
      [...document.querySelectorAll('[aria-haspopup]:not([aria-haspopup="false"]), [aria-expanded="false"], summary')].filter((e) => {
        const r = e.getBoundingClientRect();
        // Never a button that sends a form, and never a link that goes to another page.
        const sends = e.matches("input:not([type=button])") || (e.localName === "button" && e.type === "submit" && e.form);
        const goes = e.closest("a[href]") && !e.closest("a[href]").getAttribute("href").startsWith("#");
        return !sends && !goes && r.width > 0 && r.height > 0 && !e.closest(":disabled, [aria-disabled=true]") && (!e.checkVisibility || e.checkVisibility({ visibilityProperty: true }));
      }),
    );
  const out = { findings: [], shots: [], failed: 0 };
  let list = await triggers();
  const count = await list.evaluate((l) => l.length);
  for (let i = 0; i < Math.min(count, OPENINGS); i++) {
    const trigger = (await list.evaluateHandle((l, n) => l[n], i)).asElement();
    if (!trigger) continue;
    await page.evaluate(() => {
      globalThis.checkAppShown = new WeakSet([...document.querySelectorAll("body *")].filter((e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true })));
    });
    try {
      await trigger.click({ timeout: 1500, noWaitAfter: true });
    } catch {
      out.failed++; // covered, or gone: skip it
      continue;
    }
    await page.waitForTimeout(350);
    const opened = await page.evaluate(() => [...document.querySelectorAll("body *")].filter((e) => !globalThis.checkAppShown.has(e) && e.checkVisibility({ visibilityProperty: true, opacityProperty: true })).length);
    if (!opened) continue;
    const words = await trigger.evaluate((e) => globalThis.checkApp.describe(e).words).catch(() => "");
    const all = await collect(page, view.phone);
    const isNew = await page.evaluate((ids) => ids.map((id) => ((el) => el !== document.body && !globalThis.checkAppShown.has(el))(globalThis.checkApp.el(id))), all.map((f) => f.el));
    const fresh = all.filter((_, k) => isNew[k]);
    if (fresh.length) {
      const id = `${view.id}-open${out.shots.length + 1}`;
      const rects = await page.evaluate((ids) => globalThis.checkApp.rects(ids), fresh.map((f) => f.el));
      const scroll = await page.evaluate(() => ({ x: scrollX, y: scrollY }));
      const window = page.viewportSize();
      const inWindow = (r) => r && { ...r, x: r.x - scroll.x, y: r.y - scroll.y };
      out.findings.push(...fresh.map(({ el, ...f }, k) => ({ ...f, view: { ...view, id, after: words }, rect: inWindow(rects[k]) })));
      out.shots.push({ id, file: `${view.file}-open${out.shots.length + 1}`, view, shot: await page.screenshot({ animations: "disabled" }), width: window.width, height: window.height });
    }
    // Start the next one from the same page.
    lock.on = false;
    await load(page, url);
    lock.on = true;
    await inject(page, axe);
    list = await triggers();
  }
  if (count > OPENINGS) out.more = count - OPENINGS;
  return out;
}

async function checkView(browser, url, view, { axe, open }) {
  const context = await browser.newContext({
    viewport: { width: view.width, height: view.phone ? 844 : 800 },
    deviceScaleFactor: view.phone ? 2 : 1,
    hasTouch: view.phone,
    colorScheme: view.theme,
    reducedMotion: "reduce",
    serviceWorkers: "block",
    acceptDownloads: false,
  });
  try {
    await context.addInitScript(holdBack);
    const page = await context.newPage();
    page.on("dialog", (d) => d.dismiss().catch(() => {}));
    const crashes = [];
    page.on("pageerror", (e) => crashes.push(e.message.split("\n")[0]));
    // Once the page is loaded, nothing leaves it but plain reads, and it goes nowhere else.
    const lock = { on: false };
    await context.route("**/*", (route) => {
      const request = route.request();
      if (lock.on && (request.method() !== "GET" || request.isNavigationRequest())) return route.abort();
      return route.continue();
    });
    await load(page, url);
    lock.on = true;
    const light = await page.evaluate(lightness);
    const other = await page.evaluate(notTheScreen, { asked: url });
    if (other?.kind === "blank" && crashes.length) other.why += `: the page's script failed with "${crashes[0].slice(0, 160)}"`;
    if (other && other.kind !== "wall") return { view, light, error: other.why, findings: [], shots: [] };
    await inject(page, axe);
    let findings = await collect(page, view.phone);
    if (view.focus) findings.push(...(await focusFindings(page)));
    findings = await placed(page, findings, view);
    const still = await shoot(page, view);
    const shots = [{ id: view.id, file: view.file, view, ...still }];
    let failed = 0, more = 0;
    if (open && !other) {
      const opened = await openings(page, url, view, axe, lock);
      findings.push(...opened.findings);
      shots.push(...opened.shots);
      ({ failed, more = 0 } = opened);
    }
    return { view, light, error: other?.why ?? null, findings, shots, failed, more, cut: still.cut };
  } finally {
    await context.close();
  }
}

function viewsFor(widths, theme) {
  const themes = theme === "light" || theme === "dark" ? [theme] : ["light", "dark"];
  const nameOf = (w) => (w < PHONE ? "phone" : "desktop");
  const widest = Math.max(...widths);
  return themes.flatMap((t) =>
    widths.map((width) => {
      const name = widths.filter((w) => nameOf(w) === nameOf(width)).length > 1 ? `${nameOf(width)}-${width}` : nameOf(width);
      // Tabbing is a keyboard's business: once per theme, on the widest window.
      return { id: `${name}-${t}`, name, width, theme: t, phone: width < PHONE, focus: width === widest, file: t === "dark" && themes.length > 1 ? `${name}-dark` : name };
    }),
  );
}

async function checkPage(browser, url, { widths, theme, out, open, axe }) {
  const results = await Promise.all(
    viewsFor(widths, theme).map(async (view) => {
      // Menus are opened in one theme: their words and names do not change with the colors.
      const opens = open && view.theme === (theme === "dark" ? "dark" : "light");
      try {
        return await checkView(browser, url, view, { axe, open: opens });
      } catch (e) {
        return { view, error: e.message.split("\n")[0], findings: [], shots: [] };
      }
    }),
  );
  // Dark is reported only when the page really has a dark look.
  const lightOf = (t) => results.find((r) => r.view.theme === t && r.light !== undefined)?.light;
  const hasDark = theme !== "auto" || lightOf("light") - lightOf("dark") > 0.3;
  const kept = hasDark ? results : results.filter((r) => r.view.theme === "light");
  const error = kept.find((r) => r.error)?.error ?? null;
  const items = group(kept.flatMap((r) => r.findings));

  fs.mkdirSync(out, { recursive: true });
  const pictures = [];
  const marked = new Set();
  for (const { id, file, view, shot, width, height } of kept.flatMap((r) => r.shots)) {
    const marks = items.flatMap((item) =>
      (item.boxes[id] ?? [])
        .filter((b) => b.y < height && b.x < width && b.y + b.height > 0)
        .slice(0, 12)
        .map((b) => (marked.add(item.n), { n: item.n, level: item.level, ...b })),
    );
    const save = (name, bytes) => (fs.writeFileSync(path.join(out, name), bytes), pictures.push(path.join(out, name)));
    save(`${file}.png`, await mark(browser, { shot, width, height, scale: view.phone ? 2 : 1, phone: view.phone, edge: width > view.width ? view.width : null, marks }));
    save(`${file}-clean.png`, shot);
  }

  const skipped = [];
  if (kept.some((r) => r.cut)) skipped.push("the pictures stop partway down this long page; the list covers all of it");
  if (kept.some((r) => r.more)) skipped.push(`only the first ${OPENINGS} menus and disclosures were opened`);
  if (kept.some((r) => r.failed)) skipped.push("some menus or disclosures could not be pressed");
  return {
    url,
    error,
    items: items.map(({ boxes, ...item }) => ({ ...item, marked: marked.has(item.n) })),
    views: kept.map((r) => ({ name: r.view.name, width: r.view.width, theme: r.view.theme })),
    pictures,
    skipped,
  };
}

const slug = (url) => url.replace(/^\w+:\/\//, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").slice(-60) || "page";

export async function checkApp({ targets, widths = [390, 1280], theme = "auto", out, open = false }) {
  const urls = targets.map(toUrl);
  if (open && !urls.every(isLocalAddress)) throw new Error("--open presses things on the page, so it works only on an address on this computer (localhost). Nothing was checked.");
  const axe = axeSource();
  const browser = await launchBrowser();
  const root = path.resolve(out ?? path.join(os.tmpdir(), "check-app"));
  try {
    const pages = [];
    for (const url of urls) {
      const folder = urls.length > 1 ? path.join(root, `${pages.length + 1}-${slug(url)}`) : out ? root : path.join(root, slug(url));
      pages.push(await checkPage(browser, url, { widths, theme, out: folder, open, axe }));
    }
    return pages;
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && fs.existsSync(process.argv[1]) && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const args = parseArgs(process.argv.slice(2));
  const stop = (message) => {
    console.error(message);
    process.exit(2);
  };
  if (args.help) {
    console.log(args.help);
    process.exit(0);
  }
  if (args.error) stop(args.error);
  const pages = await checkApp(args).catch((e) => stop(e.message));
  const code = exitCode(pages);
  // exitCode, not exit(): a long report through a pipe is written out before the process ends.
  process.exitCode = code;
  console.log(args.json ? JSON.stringify({ exit: code, pages }, null, 2) : textReport(pages, args));
}
