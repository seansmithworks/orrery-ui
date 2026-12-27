#!/usr/bin/env node
// Check a screen as it is drawn, in any app: node <orrery-ui>/scripts/check-app.mjs <address> --has "<words>"
// It opens each address as any visit would, on a phone and a desktop. Once the screen is there (the words are visible, or
// without --has the page has loaded and settled) nothing is sent any more (check-app/lock.mjs). Then it says what is wrong in
// plain words and saves pictures with each problem marked. It clicks nothing (--open: what only opens menus, dialogs and
// disclosures, on this computer only). Exit 0: nothing to fix on the screen named. 1: something to fix. 2: not checked, or
// clean with nothing to say which screen it should be.
import fs from "node:fs";
import os from "node:os";
import crypto from "node:crypto";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { exitCode, group, isLocalAddress, parseArgs, textReport } from "./check-app/report.mjs";
import { looksSame, mark } from "./check-app/picture.mjs";
import { visit } from "./check-app/lock.mjs";

const REPO = fileURLToPath(new URL("..", import.meta.url)).replace(/\/$/, "");
const CHECKS = path.join(REPO, "artifact/check");
const script = (file) => fs.readFileSync(file, "utf8");

const PHONE = 600; // narrower than this is a phone
const TALLEST = { phone: 3600, desktop: 4000 }; // CSS pixels: a picture past this is too long to read
const SCROLLED = 60_000; // CSS pixels: an endless page is scrolled no further than this
const TAB_STOPS = 60;
const OPENINGS = 12;
const RUNS = 10; // runs of one screen whose pictures are kept
const WAIT = 15; // seconds for the words of --has to show
const LIMIT = Number(process.env.CHECK_APP_LIMIT) || 90; // seconds for one address, all its windows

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
      const browser = await chromium.launch();
      // Too old a Playwright can't hold back what a page sends over a socket.
      const context = await browser.newContext();
      const holds = !!context.routeWebSocket;
      await context.close();
      if (holds) return browser;
      await browser.close();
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

/** Nothing at all is drawn. */
function blank() {
  if (document.body?.innerText.trim()) return false;
  const things = document.querySelectorAll("img, svg, canvas, video, iframe, input:not([type=hidden]), select, textarea, button");
  return ![...things].some((e) => e.checkVisibility({ visibilityProperty: true })) && ![...document.querySelectorAll("body *")].some((e) => e.shadowRoot);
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

/** The page and the frames in it that are of the same site. */
function framesOf(page) {
  // A frame still on its way has no address yet.
  const site = (address) => (!address || address.startsWith("about:") ? "" : new URL(address).origin);
  return page.frames().filter((f) => f === page.mainFrame() || !site(f.url()) || site(f.url()) === site(page.url()));
}

const matches = (frame, words) => frame.getByText(words).locator("visible=true").elementHandles().catch(() => []);

/** Whether the words show on the page, in a web component or in a frame of the same site, before the time is up. */
async function appears(page, words) {
  for (const end = Date.now() + WAIT * 1000; ; await page.waitForTimeout(250)) {
    for (const frame of framesOf(page)) if ((await matches(frame, words)).length) return true;
    if (Date.now() > end) return false;
  }
}

/**
 * Whether a person can see this: not see-through at any step up, and once scrolled to, nothing paints over the point at its
 * middle. A clear thing on top, such as a link laid over a card, is looked through. Below the fold is fine; off the side
 * that no scrolling reaches is not.
 */
async function inSight(element) {
  const up = (node) => node.parentElement ?? node.getRootNode().host;
  const faded = (node) => {
    for (let e = node; e; e = up(e)) if (Number(getComputedStyle(e).opacity) < 0.05) return true;
    return false;
  };
  if (faded(element)) return false;
  const holds = (outer, inner) => {
    for (let e = inner; e; e = up(e)) if (e === outer) return true;
    return false;
  };
  const paints = (e) => {
    const s = getComputedStyle(e);
    // The last number of a color with an alpha; a color without one is solid.
    const alpha = /(?:^rgba\([^)]*,|\/)\s*([\d.]+%?)\)$/.exec(s.backgroundColor)?.[1];
    return /^(img|video|canvas|iframe)$/.test(e.localName) || s.backgroundImage !== "none" || s.backdropFilter !== "none" || alpha === undefined || parseFloat(alpha) > 0;
  };
  // Whether a thing lying over the words hides them: it, or a box around it that is not around them too, paints.
  const covers = (hit) => {
    for (let e = hit; e && !holds(e, element); e = up(e)) if (paints(e)) return !faded(hit);
    return false;
  };
  // Everything at a point, topmost first, what is inside web components included.
  const stack = (root, x, y) => root.elementsFromPoint(x, y).filter((e) => e.getRootNode() === root).flatMap((e) => (e.shadowRoot ? [...stack(e.shadowRoot, x, y), e] : [e]));
  // In the middle of the window first, then at its top or bottom, clear of whatever stays in the middle.
  for (const block of ["center", "start", "end"]) {
    element.scrollIntoView({ block, inline: "nearest", behavior: "instant" });
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const range = document.createRange();
    range.selectNodeContents(element);
    const box = [...range.getClientRects(), element.getBoundingClientRect()].find((r) => r.width && r.height);
    if (!box) return false;
    const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
    for (const hit of stack(document, x, y)) {
      if (holds(element, hit) || holds(hit, element)) return true;
      if (covers(hit)) break;
    }
  }
  return false;
}

/** What became of the words by the time of a picture: null while a person can still see them. */
async function lost(page, words, view) {
  const where = `on the ${view.name} (${view.width} px wide)`;
  let there = false;
  for (const frame of framesOf(page)) {
    for (const element of await matches(frame, words)) {
      there = true;
      let seen = await element.evaluate(inSight).catch(() => false);
      // A frame that is itself hidden hides what is in it.
      for (let f = frame; seen && f.parentFrame(); f = f.parentFrame()) seen = await (await f.frameElement()).evaluate(inSight).catch(() => false);
      if (seen) return null;
    }
  }
  return there
    ? `Your words are hidden ${where}: '${words}' is on the page but see-through, covered or off the screen.`
    : `Your words went away ${where}: '${words}' showed, and was gone when the picture was taken.`;
}

/** A fresh drawing of the page, locked from the moment the screen is there. */
async function draw(browser, url, view, has, sink) {
  const drawn = await visit(browser, {
    viewport: { width: view.width, height: view.phone ? 844 : 800 },
    deviceScaleFactor: view.phone ? 2 : 1,
    hasTouch: view.phone,
    colorScheme: view.theme,
    reducedMotion: "reduce",
    serviceWorkers: "block",
    acceptDownloads: false,
  });
  const { context, page } = drawn;
  sink.contexts.push(context);
  try {
    let response;
    try {
      response = await page.goto(url, { waitUntil: has ? "domcontentloaded" : "load", timeout: 30_000 });
    } catch (e) {
      throw new Error(/ERR_CONNECTION_REFUSED/.test(e.message) ? `nothing answers at ${url}. Is the app running?` : `the page did not load: ${e.message.split("\n")[0].replace(/^page\.goto: /, "")}`);
    }
    // A missing page may be the screen that was asked for; any other refusal is not a screen.
    const status = response?.status();
    if (response && !response.ok() && status !== 304 && status !== 404) throw new Error(`the server answered ${status} for ${url}`);
    let found = true;
    if (has) found = await appears(page, has);
    else {
      await page.waitForLoadState("networkidle", { timeout: 3000 }).catch(() => {});
      await page.waitForFunction(() => !!document.body?.innerText.trim() || !!document.querySelector("img, canvas, video, svg"), null, { timeout: 4000 }).catch(() => {});
    }
    await drawn.shut();
    await page.waitForLoadState("load", { timeout: 10_000 }).catch(() => {});
    if (has) await page.waitForLoadState("networkidle", { timeout: 3000 }).catch(() => {});
    const height = await page.evaluate(async (most) => {
      const wait = (ms) => new Promise((done) => setTimeout(done, ms));
      await document.fonts?.ready;
      for (let y = 0; y < Math.min(document.documentElement.scrollHeight, most); y += innerHeight) {
        scrollTo({ top: y, behavior: "instant" });
        await wait(60);
      }
      scrollTo({ top: 0, behavior: "instant" });
      await wait(300);
      await Promise.race([Promise.allSettled(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished)), wait(1500)]);
      return document.documentElement.scrollHeight;
    }, SCROLLED);
    return { ...drawn, found, status, height };
  } catch (e) {
    await context.close();
    throw e;
  }
}

async function inject(page, axe) {
  for (const source of [script(path.join(CHECKS, "screen.js")), script(path.join(CHECKS, "crowding.js")), script(path.join(REPO, "scripts/check-app/in-page.js"))])
    await page.evaluate(source);
  await page.evaluate(axe);
}

/** Every finding on the page as it is now, and how much the rules could not decide. */
async function collect(page, phone) {
  const screen = await page.evaluate(() => globalThis.checkApp.screen(true));
  // Cut off without scrolling is a phone's trouble: across a wide window it is a carousel.
  const kept = screen.filter((f) => phone || f.rule !== "sideways-scroll" || /^the page scrolls sideways/.test(f.data.detail));
  const { findings, unsure } = await page.evaluate(() => globalThis.checkApp.axe());
  return { findings: [...kept, ...findings, ...(phone ? await page.evaluate(() => globalThis.checkApp.viewport()) : [])], unsure };
}

/** Tab through the page and compare the window with and without the focus: when not one pixel differs, nothing shows it. */
async function focusFindings(page) {
  const found = [];
  // Two frames first: on a busy machine the screen can still show the stop before.
  const picture = async () => {
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    return page.screenshot({ animations: "disabled", caret: "hide" });
  };
  await page.evaluate(() => (globalThis.checkApp.deep()?.blur(), scrollTo({ top: 0, behavior: "instant" })));
  // Tabbing scrolls the boxes it goes into: where each stood is put back before the picture is taken.
  await page.evaluate(() => (globalThis.checkAppScrolled = [...globalThis.checkApp.every()].filter((e) => e.scrollHeight > e.clientHeight || e.scrollWidth > e.clientWidth).map((e) => [e, e.scrollLeft, e.scrollTop])));
  const stops = new Set();
  for (let i = 0; i < TAB_STOPS; i++) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const e = globalThis.checkApp.deep();
      if (!e || e === document.body || e === document.documentElement) return null;
      const r = e.getBoundingClientRect();
      const over = e.getRootNode().elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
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
    await page.evaluate(({ x, y }) => (globalThis.checkApp.deep().blur(), scrollTo({ left: x, top: y, behavior: "instant" })), stop);
    await page.waitForTimeout(30);
    const ringed = () => page.evaluate((id) => ((s) => s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0)(getComputedStyle(globalThis.checkApp.el(id))), stop.id);
    // One drawn with a ring when it has no focus can't show a new one, and a page of examples draws them that way: not judged.
    if (looksSame(focused, await picture()) && !(await ringed()))
      found.push(await page.evaluate(({ id, typing }) => ({ rule: "no-focus", data: { typing }, el: id, thing: globalThis.checkApp.describe(globalThis.checkApp.el(id)) }), stop));
    // Back where it was, so that the next Tab goes on from here.
    await page.evaluate((id) => globalThis.checkApp.el(id).focus({ preventScroll: true }), stop.id);
  }
  const total = await page.evaluate(() => globalThis.checkApp.tabbable());
  await page.evaluate(() => {
    globalThis.checkApp.deep()?.blur();
    for (const [e, left, top] of globalThis.checkAppScrolled) e.scrollTo({ left, top, behavior: "instant" });
    scrollTo({ top: 0, behavior: "instant" });
  });
  // Said, never left silent: a longer page than this was only tabbed part of the way.
  return { found, short: stops.size >= TAB_STOPS && total > stops.size ? total : 0 };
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

/** One menu, dialog or disclosure, pressed on a drawing of its own: what it shows is checked too. */
async function opening(browser, url, view, { axe, has }, sink, i) {
  const { context, page, lock, crashes, found, counted } = await draw(browser, url, view, has, sink);
  try {
    // The address after any redirect has to be this computer's too, before anything is pressed.
    if (!isLocalAddress(page.url())) return { away: true };
    if (!found) return { failed: true };
    // Asked before the press: a dialog is meant to cover them.
    const gone = has && (await lost(page, has, view));
    if (gone) return { gone };
    await inject(page, axe);
    const trigger = (await page.evaluateHandle((k) => globalThis.checkApp.triggers()[k], i)).asElement();
    if (!trigger) return { failed: true };
    await page.evaluate(() => (globalThis.checkAppShown = new WeakSet(globalThis.checkApp.every().filter(globalThis.checkApp.visible))));
    lock.pressed = true;
    try {
      await trigger.click({ timeout: 1500, noWaitAfter: true });
    } catch {
      return { failed: true }; // covered, or gone: skip it
    }
    await page.waitForTimeout(350);
    if (!(await page.evaluate(() => globalThis.checkApp.every().some((e) => !globalThis.checkAppShown.has(e) && globalThis.checkApp.visible(e))))) return { stopped: await counted() };
    const words = await trigger.evaluate((e) => globalThis.checkApp.describe(e).words).catch(() => "");
    const { findings } = await collect(page, view.phone);
    const isNew = await page.evaluate((ids) => ids.map((id) => ((el) => el !== document.body && !globalThis.checkAppShown.has(el))(globalThis.checkApp.el(id))), findings.map((f) => f.el));
    const fresh = findings.filter((_, k) => isNew[k]);
    if (!fresh.length) return { stopped: await counted() };
    const id = `${view.id}-open${sink.shots.length}`;
    const rects = await page.evaluate((ids) => globalThis.checkApp.rects(ids), fresh.map((f) => f.el));
    const scroll = await page.evaluate(() => ({ x: scrollX, y: scrollY }));
    const inWindow = (r) => r && { ...r, x: r.x - scroll.x, y: r.y - scroll.y };
    const window = page.viewportSize();
    const spoken = (await page.evaluate(() => globalThis.checkApp.words())).map(inWindow);
    return {
      stopped: await counted(),
      findings: fresh.map(({ el, ...f }, k) => ({ ...f, view: { ...view, id, after: words }, rect: inWindow(rects[k]) })),
      shot: { id, file: `${view.file}-open${sink.shots.length}`, view, shot: await page.screenshot({ animations: "disabled" }), width: window.width, height: window.height, words: spoken },
    };
  } finally {
    sink.crashes.push(...crashes);
    await context.close();
  }
}

/** One window's check. What it finds goes into `sink` as it goes, so that a check cut short still says what it saw. */
async function checkView(browser, url, view, options, sink) {
  const { axe, open, has } = options;
  const { context, page, crashes, found, status, height, counted } = await draw(browser, url, view, has, sink);
  sink.crashes = crashes;
  let count = 0;
  try {
    Object.assign(sink, { status, height, light: await page.evaluate(lightness) });
    if (!found) {
      const there = await page.evaluate(() => ({ title: document.title.trim(), heading: document.querySelector("h1, h2, h3")?.innerText.trim().replace(/\s+/g, " ").slice(0, 80) }));
      sink.absent = `Your screen didn't appear on the ${view.name} (${view.width} px wide): I waited ${WAIT} s for '${has}'. This is what was there: ${there.title ? `the page titled "${there.title}"` : "a page with no title"}, ${there.heading ? `headed "${there.heading}"` : "with no heading"}.`;
      sink.shots.push({ id: view.id, file: view.file, view, ...(await shoot(page, view)), words: [] });
      return;
    }
    if (!has && (await page.evaluate(blank))) {
      sink.error = "nothing is drawn on the page";
      return;
    }
    sink.doing = "the rules";
    await inject(page, axe);
    const { findings, unsure } = await collect(page, view.phone);
    sink.unjudged = { ...(await page.evaluate(() => globalThis.checkApp.unjudged())), ...unsure };
    sink.findings.push(...(await placed(page, findings, view)));
    if (view.focus) {
      sink.doing = "the keyboard check";
      const focus = await focusFindings(page);
      sink.short = focus.short;
      sink.findings.push(...(await placed(page, focus.found, view)));
    }
    sink.doing = "the picture";
    const still = await shoot(page, view);
    sink.shots.push({ id: view.id, file: view.file, view, ...still, words: await page.evaluate(() => globalThis.checkApp.words()) });
    sink.cut = still.cut;
    // Asked again now that the picture is taken: words that showed once may be gone, or under something.
    sink.absent = (has && (await lost(page, has, view))) || undefined;
    sink.stopped = await counted();
    if (open) count = await page.evaluate(() => globalThis.checkApp.triggers().length);
  } finally {
    await context.close();
  }
  sink.doing = "the menus";
  for (let i = 0; i < Math.min(count, OPENINGS); i++) {
    const opened = await opening(browser, url, view, options, sink, i);
    sink.stopped = Math.max(sink.stopped, opened.stopped ?? 0);
    sink.failed ||= opened.failed;
    sink.absent ||= opened.gone;
    sink.away ||= opened.away;
    sink.findings.push(...(opened.findings ?? []));
    if (opened.shot) sink.shots.push(opened.shot);
  }
  if (count > OPENINGS) sink.more = count - OPENINGS;
}

const uniqueByWindow = (results) => [...new Map(results.map((r) => [r.view.name, r.absent])).values()];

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

async function checkPage(browser, url, { widths, theme, out, open, has, axe }) {
  let timer;
  const late = new Promise((done) => (timer = setTimeout(done, LIMIT * 1000, true)));
  const results = await Promise.all(
    viewsFor(widths, theme).map(async (view) => {
      // Menus are opened in one theme: their words and names do not change with the colors.
      const opens = open && view.theme === (theme === "dark" ? "dark" : "light");
      const sink = { view, findings: [], shots: [], crashes: [], contexts: [], doing: "loading the page" };
      const run = checkView(browser, url, view, { axe, open: opens, has }, sink).then(
        () => false,
        (e) => ((sink.error = e.message.split("\n")[0]), false),
      );
      const cutShort = await Promise.race([run, late]);
      // Not waited for: a page stuck in its own script may never let go.
      if (cutShort) sink.contexts.forEach((c) => c.close().catch(() => {}));
      return { ...sink, late: cutShort && sink.doing, findings: [...sink.findings], shots: [...sink.shots] };
    }),
  );
  clearTimeout(timer);
  // Dark is reported only when the page really has a dark look.
  const lightOf = (t) => results.find((r) => r.view.theme === t && r.light !== undefined)?.light;
  const hasDark = theme !== "auto" || lightOf("light") - lightOf("dark") > 0.3;
  const kept = hasDark ? results : results.filter((r) => r.view.theme === "light");
  const unfinished = results.filter((r) => r.late).map((r) => `${r.view.name} ${r.view.theme}, from ${r.late} on`);
  const error = unfinished.length ? `it did not finish within ${LIMIT} s. Not done: ${unfinished.join("; ")}` : (kept.find((r) => r.error)?.error ?? null);
  // Every crash is said. One only ever seen after something was held back may be the holding's doing.
  const free = new Set(kept.flatMap((r) => r.crashes.filter((c) => !c.held).map((c) => c.message)));
  const crashed = kept.flatMap((r) =>
    r.crashes.map(({ message }) => ({ rule: "script-crash", data: { message, held: !free.has(message) }, view: r.view, thing: { key: `crash ${message}`, shape: `crash ${message}`, kind: "page", words: "", near: "", component: "", selector: "" } })),
  );
  const why = [...new Set(crashed.map((c) => `"${c.data.message}"`))].join(", ");
  const gone = uniqueByWindow(kept.filter((r) => r.absent)).join(" ");
  const absent = gone && `${gone}${why ? ` A script on it crashed: ${why}.` : ""}`;
  const items = group(absent ? [] : [...kept.flatMap((r) => r.findings), ...crashed]);
  const skipped = [];
  let unmarked = false;

  fs.mkdirSync(out, { recursive: true });
  const pictures = [];
  const marked = new Set();
  for (const { id, file, view, shot, width, height, words } of kept.flatMap((r) => r.shots)) {
    const marks = items.flatMap((item) =>
      (item.boxes[id] ?? [])
        .filter((b) => b.y < height && b.x < width && b.y + b.height > 0)
        .slice(0, 12)
        .map((b) => (marked.add(item.n), { n: item.n, level: item.level, ...b })),
    );
    const save = (name, bytes) => (fs.writeFileSync(path.join(out, name), bytes), pictures.push(path.join(out, name)));
    try {
      save(`${file}.png`, await mark(browser, { shot, width, height, scale: view.phone ? 2 : 1, phone: view.phone, edge: width > view.width ? view.width : null, marks, words }));
    } catch {
      // A browser short of memory can refuse the drawing: the list and the plain picture are still worth having.
      marks.forEach((m) => marked.delete(m.n));
      unmarked = true;
      skipped.push(`the numbers could not be drawn on the ${view.name} picture; see ${file}-clean.png`);
    }
    save(`${file}-clean.png`, shot);
  }

  const most = (of) => Math.max(0, ...kept.map((r) => of(r) ?? 0));
  const note = (n, words) => n && skipped.push(words(n));
  note(most((r) => r.stopped), (n) => `anything that needed the ${n} ${n === 1 ? "thing" : "things"} the page tried to send or do after your screen appeared; check-app stopped ${n === 1 ? "it" : "them"}`);
  note(most((r) => r.unjudged?.contrast), (n) => `the contrast of ${n} ${n === 1 ? "piece" : "pieces"} of text over a picture, a gradient or the like (look at those yourself)`);
  note(most((r) => r.unjudged?.other), (n) => `${n} more ${n === 1 ? "point" : "points"} the accessibility rules could not decide`);
  note(most((r) => r.unjudged?.hints), (n) => `the contrast of the hint text in ${n} empty ${n === 1 ? "field" : "fields"} (placeholders)`);
  note(most((r) => r.unjudged?.components), (n) => `inside ${n} web ${n === 1 ? "component" : "components"}, anything but focus and the standard accessibility rules`);
  note(most((r) => r.short), (n) => `the keyboard check covered only the first ${TAB_STOPS} of ${n} things`);
  const tall = most((r) => r.height);
  if (tall > SCROLLED) skipped.push(`the page is ${tall} pixels tall and was scrolled only to ${SCROLLED}: what first appears further down was not checked`);
  else if (kept.some((r) => r.cut)) skipped.push("the pictures stop partway down this long page; the list covers all of it");
  if (kept.some((r) => r.more)) skipped.push(`only the first ${OPENINGS} menus and disclosures were opened`);
  if (kept.some((r) => r.failed)) skipped.push("some menus or disclosures could not be pressed");
  if (kept.some((r) => r.away)) skipped.push("menus and disclosures: the address led off this computer, so nothing was pressed");
  return {
    url,
    error: error && why && !items.length ? `${error}. A script on the page crashed: ${why}` : error,
    absent: absent || undefined,
    unmarked,
    unsure: !has,
    status: kept.find((r) => r.status)?.status,
    items: items.map(({ boxes, ...item }) => ({ ...item, marked: marked.has(item.n) })),
    views: kept.filter((r) => !r.late).map((r) => ({ name: r.view.name, width: r.view.width, theme: r.view.theme })),
    pictures,
    skipped,
  };
}

const slug = (url) => url.replace(/^\w+:\/\//, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").slice(-60) || "page";

const MINE = ".check-app"; // in a folder of pictures: what was written there, and so what may be cleared

/** A new folder for this run's pictures, in one kept for this screen of this app. Old runs of ours are cleared. */
function runFolder(url) {
  const screen = path.join(os.tmpdir(), "check-app", `${slug(url)}-${crypto.createHash("sha1").update(`${process.cwd()} ${url}`).digest("hex").slice(0, 6)}`);
  fs.mkdirSync(screen, { recursive: true });
  // A run is ours while it is named as its own list says: one that was renamed to keep it is the person's.
  const listed = (name) => {
    try {
      return fs.readFileSync(path.join(screen, name, MINE), "utf8").split("\n");
    } catch {
      return [];
    }
  };
  const old = fs.readdirSync(screen).filter((name) => listed(name)[0] === name).sort();
  for (const name of old.slice(0, Math.max(0, old.length - RUNS + 1))) {
    const run = path.join(screen, name);
    for (const file of [...listed(name).slice(1), MINE]) if (file) fs.rmSync(path.join(run, path.basename(file)), { force: true });
    if (!fs.readdirSync(run).length) fs.rmdirSync(run);
  }
  return path.join(screen, `${new Date().toISOString().replace(/[:.]/g, "-")}-${process.pid}`);
}

export async function checkApp({ targets, widths = [390, 1280], theme = "auto", out, open = false, has = null }) {
  const urls = targets.map(toUrl);
  if (open && !urls.every(isLocalAddress)) throw new Error("--open presses things on the page, so it works only on an address on this computer (localhost). Nothing was checked.");
  const axe = axeSource();
  const browser = await launchBrowser();
  try {
    const pages = [];
    for (const url of urls) {
      const folder = !out ? runFolder(url) : path.resolve(out, urls.length > 1 ? `${pages.length + 1}-${slug(url)}` : ".");
      const page = await checkPage(browser, url, { widths, theme, out: folder, open, has, axe });
      if (!out) fs.writeFileSync(path.join(folder, MINE), [folder, ...page.pictures].map((p) => path.basename(p)).join("\n"));
      pages.push(page);
    }
    return pages;
  } finally {
    // A browser with a page stuck in its own script can be slow to close.
    await Promise.race([browser.close(), new Promise((done) => setTimeout(done, 5000).unref())]);
  }
}

if (process.argv[1] && fs.existsSync(process.argv[1]) && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  // Whatever goes wrong here, it ends as "not checked", in words. Never as a stack trace, and never as "something to fix".
  const stop = (message) => {
    console.error(message);
    process.exit(2);
  };
  const failed = (e) => stop(/nothing was checked/i.test(e?.message) ? e.message : `Not checked: check-app itself failed: ${String(e?.message ?? e).split("\n")[0]}`);
  process.on("uncaughtException", failed);
  process.on("unhandledRejection", failed);
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(args.help);
    process.exit(0);
  }
  if (args.error) stop(args.error);
  const pages = await checkApp(args).catch(failed);
  const code = exitCode(pages);
  // exitCode, not exit(): a long report through a pipe is written out before the process ends.
  process.exitCode = code;
  console.log(args.json ? JSON.stringify({ exit: code, pages }, null, 2) : textReport(pages, args));
  // Anything a stuck page left open does not keep the command running.
  setTimeout(() => process.exit(), 5000).unref();
}
