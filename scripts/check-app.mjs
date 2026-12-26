#!/usr/bin/env node
// Check a screen as it is drawn, in any app: node <orrery-ui>/scripts/check-app.mjs <address> [...]
// It loads each address on a phone and a desktop, says what is wrong in plain words and saves pictures with each problem
// marked. It clicks nothing (--open: what only opens menus, dialogs and disclosures, on this computer only) and sends no
// form. Once a page has loaded, only plain reads leave it, for as long as it lives. Exit 0: nothing to fix. 1: something to
// fix. 2: not checked, or in doubt whether this was the screen (--anyway says it is).
import fs from "node:fs";
import os from "node:os";
import crypto from "node:crypto";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { exitCode, group, isLocalAddress, parseArgs, textReport } from "./check-app/report.mjs";
import { looksSame, mark } from "./check-app/picture.mjs";

const REPO = fileURLToPath(new URL("..", import.meta.url)).replace(/\/$/, "");
const CHECKS = path.join(REPO, "artifact/check");
const script = (file) => fs.readFileSync(file, "utf8");

const PHONE = 600; // narrower than this is a phone
const TALLEST = { phone: 3600, desktop: 4000 }; // CSS pixels: a picture past this is too long to read
const SCROLLED = 60_000; // CSS pixels: an endless page is scrolled no further than this
const TAB_STOPS = 60;
const OPENINGS = 12;
const RUNS = 10; // runs of one screen whose pictures are kept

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

/** Run before the page's own scripts: a form is never sent and no window is opened, whatever the page does. */
function holdBack() {
  addEventListener("submit", (e) => e.preventDefault(), true);
  HTMLFormElement.prototype.submit = () => {};
  window.open = () => null;
  window.print = () => {};
  // What can't be held back once the page has loaded is not there at all.
  window.SharedWorker = window.WebTransport = undefined;
  // Which things the page listens for a click on: a link with a listener may well do something.
  const listens = (globalThis.checkAppListens = new WeakSet());
  const add = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (type, ...rest) {
    if (type === "click" && this) listens.add(this);
    return add.call(this || window, type, ...rest);
  };
}

/** Signs that the page is still being drawn: said in words, or null. */
function stillLoading() {
  const squash = (s) => (s || "").replace(/\s+/g, " ").trim();
  const shown = (e) => e.getBoundingClientRect().height > 0 && e.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  const all = [...(document.body?.querySelectorAll("*") ?? [])];
  if (all.some((e) => e.getAttribute("aria-busy") === "true" && shown(e))) return "part of it is marked busy";
  const says = all.find((e) => !e.children.length && /^((loading|please wait)( [\w ]{0,24})?(…|\.{3})|loading)$/i.test(squash(e.textContent)) && !e.closest("button, code, pre") && shown(e));
  if (says) return `it says "${squash(says.textContent)}"`;
  if (all.some((e) => /skeleton|shimmer/i.test(e.getAttribute("class") || "") && shown(e))) return "placeholder blocks are still drawn";
  // Bars with nothing in them, on a page with hardly a word, stand where the words will go.
  const bar = (e) => {
    if (e.children.length || e.textContent.trim() || e.matches("img, input, textarea, select, button, hr, svg, canvas, video, iframe")) return false;
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    return r.height >= 8 && r.height <= 80 && r.width >= 3 * r.height && (s.backgroundImage !== "none" || !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(s.backgroundColor)) && shown(e);
  };
  return squash(document.body?.innerText).split(" ").length < 40 && all.filter(bar).length >= 4 ? "only empty placeholder blocks are drawn" : null;
}

/** What the drawn page is, when it may not be the screen that was asked for. `hard`: there is nothing to check. */
function notTheScreen({ asked, loading }) {
  const squash = (s) => (s || "").replace(/\s+/g, " ").trim();
  const overlay = document.querySelector("vite-error-overlay");
  if (overlay) return { hard: true, why: `the dev server shows an error screen: "${squash(overlay.shadowRoot?.querySelector(".message-body, .message")?.textContent).slice(0, 160)}"` };
  const next = document.querySelector("nextjs-portal")?.shadowRoot?.querySelector("[data-nextjs-dialog], [data-nextjs-dialog-overlay]");
  if (next) return { hard: true, why: `the app shows an error screen: "${squash(next.textContent).slice(0, 160)}"` };
  if (loading) return { why: `the page is still loading after 10 seconds (${loading})` };
  const text = squash(document.body?.innerText);
  const shown = (e) => e.checkVisibility({ visibilityProperty: true });
  const all = (selector) => [...document.querySelectorAll(selector)].filter(shown);
  if (!text && !all("img, svg, canvas, video, iframe, input:not([type=hidden]), select, textarea, button").length && !all("body *").some((e) => e.shadowRoot)) return { hard: true, why: "nothing is drawn on the page" };
  const words = text.split(" ").length;
  // An error screen says so as a heading of its own, or in a line that is nothing else. A list that mentions one does not.
  const PHRASE = /^(application error\b.{0,160}|unhandled (runtime )?error|something went wrong|(\d{3} )?internal server error|unexpected application error|failed to compile|this page (could not|couldn['’]t) be found|page not found|404( not found)?)\s*[.!:]?$/i;
  const heading = all("h1, h2").find((e) => PHRASE.test(squash(e.textContent)));
  const line = all("h3, p, pre, div, span").find((e) => !e.children.length && !e.closest("li, table, code") && (PHRASE.test(squash(e.textContent)) || /^(\w*error: .{1,120}|failed to (fetch|load)\b.{0,40})$/i.test(squash(e.textContent))));
  if ((words < 150 && heading) || (words < 60 && line)) return { why: `the page looks like an error screen: "${text.slice(0, 160)}"` };
  // A sign-in wall is named as one. "Sign-in and security" in an account's settings is not.
  const SIGN = /^((sign|log)[ -]?(in|on)|welcome back)(( to| with)\b.{0,40})?[.!]?$/i;
  const labels = all("h1, h2, h3, button, [type=submit]").map((e) => squash(e.textContent || e.value));
  const signed = labels.some((l) => SIGN.test(l)) || /^(sign|log)[ -]?in\b(?! (and|&))/i.test(document.title);
  const wall =
    (all("input[type=password]").length && signed && words < 120) ||
    (all("input[type=email]").length && words < 60 && labels.some((l) => /magic link|(email|send) me .{0,20}link/i.test(l))) ||
    (words < 60 && /please (sign|log)[ -]?in\b|(sign|log)[ -]?in (to (continue|view|see|access)|required)/i.test(text));
  const meant = /\b(log-?in|sign-?in|sign-?up|register|auth|password)\b/i;
  const to = new URL(location.href), from = new URL(asked);
  const sent = meant.test(to.pathname) && !meant.test(from.pathname) && to.href !== from.href;
  if (sent || (wall && !meant.test(from.pathname + from.hash)))
    return { why: `the page asks you to sign in${sent ? ` (it went to ${to.pathname})` : ""}, so the screen behind it may not have been checked (the sign-in screen's own address, such as /login, is checked as it is)` };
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

/**
 * A fresh drawing of the page, settled and locked. From the moment its own load is over, and until it is gone, only plain
 * reads leave it: every other request is stopped, and every socket message to the server is dropped. After a press
 * (`lock.pressed`) a read by a script is stopped too, since a GET can act. Each stop is counted.
 */
async function draw(browser, url, view) {
  const context = await browser.newContext({
    viewport: { width: view.width, height: view.phone ? 844 : 800 },
    deviceScaleFactor: view.phone ? 2 : 1,
    hasTouch: view.phone,
    colorScheme: view.theme,
    reducedMotion: "reduce",
    serviceWorkers: "block",
    acceptDownloads: false,
  });
  const lock = { on: false, pressed: false, stopped: 0 };
  const crashes = [];
  try {
    await context.addInitScript(holdBack);
    await context.route("**/*", (route) => {
      const request = route.request();
      // Going elsewhere is stopped too. A frame inside the page may still load what it shows, until something is pressed.
      const goes = request.isNavigationRequest() && (lock.pressed || !request.frame().parentFrame());
      const acts = request.method() !== "GET" || goes || (lock.pressed && /^(fetch|xhr|eventsource)$/.test(request.resourceType()));
      if (!lock.on || !acts) return route.continue();
      lock.stopped++;
      return route.abort("aborted");
    });
    await context.routeWebSocket(/.*/, (socket) => {
      const server = socket.connectToServer();
      socket.onMessage((message) => (lock.on ? lock.stopped++ : server.send(message)));
    });
    const page = await context.newPage();
    page.on("dialog", (d) => d.dismiss().catch(() => {}));
    // A crash after something was stopped may be the stop's own doing.
    page.on("pageerror", (e) => lock.stopped || crashes.push(e.message.split("\n")[0].slice(0, 200)));
    // A socket opened inside a worker is not the context's to route: its send is taken away when the lock goes on.
    const hush = (worker) => worker.evaluate(() => self.WebSocket && (WebSocket.prototype.send = () => {})).catch(() => {});
    page.on("worker", (worker) => lock.on && hush(worker));

    let response;
    try {
      response = await page.goto(url, { waitUntil: "load", timeout: 30_000 });
    } catch (e) {
      throw new Error(/ERR_CONNECTION_REFUSED/.test(e.message) ? `nothing answers at ${url}. Is the app running?` : `the page did not load: ${e.message.split("\n")[0].replace(/^page\.goto: /, "")}`);
    }
    // A missing page may be the screen that was asked for; any other refusal is not a screen.
    const missing = response?.status() === 404;
    if (response && !response.ok() && response.status() !== 304 && !missing) throw new Error(`the server answered ${response.status()} for ${url}`);
    // Asked from here, not waited on in the page: a strict content policy stops the page running a test written as text.
    const settle = async () => {
      for (const end = Date.now() + 10_000; Date.now() < end && (await page.evaluate(stillLoading)); ) await page.waitForTimeout(250);
    };
    await page.waitForLoadState("networkidle", { timeout: 3000 }).catch(() => {});
    await page.waitForFunction(() => !!document.body?.innerText.trim() || !!document.querySelector("img, canvas, video, svg"), null, { timeout: 4000 }).catch(() => {});
    await settle();
    lock.on = true;
    await Promise.all(page.workers().map(hush));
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
    await settle();
    const doubt = (await page.evaluate(notTheScreen, { asked: url, loading: await page.evaluate(stillLoading) })) ?? (missing ? { why: `the server answered 404 for ${url}` } : null);
    // A context closed with its lock on: what the page sends on its way out is stopped with the rest.
    return { context, page, lock, crashes, doubt, height };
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
async function opening(browser, url, view, axe, i, n) {
  const { context, page, lock } = await draw(browser, url, view);
  try {
    // The address after any redirect has to be this computer's too, before anything is pressed.
    if (!isLocalAddress(page.url())) return { away: true };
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
    if (!(await page.evaluate(() => globalThis.checkApp.every().some((e) => !globalThis.checkAppShown.has(e) && globalThis.checkApp.visible(e))))) return { stopped: lock.stopped };
    const words = await trigger.evaluate((e) => globalThis.checkApp.describe(e).words).catch(() => "");
    const { findings } = await collect(page, view.phone);
    const isNew = await page.evaluate((ids) => ids.map((id) => ((el) => el !== document.body && !globalThis.checkAppShown.has(el))(globalThis.checkApp.el(id))), findings.map((f) => f.el));
    const fresh = findings.filter((_, k) => isNew[k]);
    if (!fresh.length) return { stopped: lock.stopped };
    const id = `${view.id}-open${n}`;
    const rects = await page.evaluate((ids) => globalThis.checkApp.rects(ids), fresh.map((f) => f.el));
    const scroll = await page.evaluate(() => ({ x: scrollX, y: scrollY }));
    const inWindow = (r) => r && { ...r, x: r.x - scroll.x, y: r.y - scroll.y };
    const window = page.viewportSize();
    const spoken = (await page.evaluate(() => globalThis.checkApp.words())).map(inWindow);
    return {
      stopped: lock.stopped,
      findings: fresh.map(({ el, ...f }, k) => ({ ...f, view: { ...view, id, after: words }, rect: inWindow(rects[k]) })),
      shot: { id, file: `${view.file}-open${n}`, view, shot: await page.screenshot({ animations: "disabled" }), width: window.width, height: window.height, words: spoken },
    };
  } finally {
    await context.close();
  }
}

async function checkView(browser, url, view, { axe, open, anyway }) {
  const { context, page, lock, crashes, doubt, height } = await draw(browser, url, view);
  let out, count = 0;
  try {
    const light = await page.evaluate(lightness);
    if (doubt?.hard) return { view, light, error: crashes.length ? `${doubt.why}: the page's script failed with "${crashes[0]}"` : doubt.why, findings: [], shots: [] };
    await inject(page, axe);
    let { findings, unsure } = await collect(page, view.phone);
    let short = 0;
    if (view.focus) {
      const focus = await focusFindings(page);
      findings.push(...focus.found);
      short = focus.short;
    }
    findings = await placed(page, findings, view);
    for (const message of new Set(crashes))
      findings.push({ rule: "script-crash", data: { message }, view, thing: { key: `crash ${message}`, shape: `crash ${message}`, kind: "page", words: "", near: "", component: "", selector: "" } });
    const still = await shoot(page, view);
    const words = await page.evaluate(() => globalThis.checkApp.words());
    const unjudged = { ...(await page.evaluate(() => globalThis.checkApp.unjudged())), ...unsure };
    out = { view, light, doubt: doubt?.why, findings, shots: [{ id: view.id, file: view.file, view, ...still, words }], unjudged, short, height, cut: still.cut, stopped: lock.stopped };
    if (open && (!doubt || anyway)) {
      count = await page.evaluate(() => globalThis.checkApp.triggers().length);
    }
  } finally {
    await context.close();
  }
  for (let i = 0; i < Math.min(count, OPENINGS); i++) {
    const opened = await opening(browser, url, view, axe, i, out.shots.length);
    out.stopped = Math.max(out.stopped, opened.stopped ?? 0);
    out.failed ||= opened.failed;
    out.away ||= opened.away;
    out.findings.push(...(opened.findings ?? []));
    if (opened.shot) out.shots.push(opened.shot);
  }
  if (count > OPENINGS) out.more = count - OPENINGS;
  return out;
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

async function checkPage(browser, url, { widths, theme, out, open, anyway, axe }) {
  const results = await Promise.all(
    viewsFor(widths, theme).map(async (view) => {
      // Menus are opened in one theme: their words and names do not change with the colors.
      const opens = open && view.theme === (theme === "dark" ? "dark" : "light");
      try {
        return await checkView(browser, url, view, { axe, open: opens, anyway });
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
  const doubt = kept.find((r) => r.doubt)?.doubt ?? null;
  const items = group(kept.flatMap((r) => r.findings));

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
    save(`${file}.png`, await mark(browser, { shot, width, height, scale: view.phone ? 2 : 1, phone: view.phone, edge: width > view.width ? view.width : null, marks, words }));
    save(`${file}-clean.png`, shot);
  }

  const most = (of) => Math.max(0, ...kept.map((r) => of(r) ?? 0));
  const skipped = [];
  const note = (n, words) => n && skipped.push(words(n));
  if (doubt && anyway) skipped.push(`whether this is the screen you meant: ${doubt} (taken as yours, with --anyway)`);
  note(most((r) => r.stopped), (n) => `anything that needed the ${n} ${n === 1 ? "thing" : "things"} the page tried to send or do after it had loaded; check-app stopped ${n === 1 ? "it" : "them"}`);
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
    error,
    doubt: anyway ? null : doubt,
    items: items.map(({ boxes, ...item }) => ({ ...item, marked: marked.has(item.n) })),
    views: kept.map((r) => ({ name: r.view.name, width: r.view.width, theme: r.view.theme })),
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
  const old = fs.readdirSync(screen).filter((name) => fs.existsSync(path.join(screen, name, MINE))).sort();
  for (const name of old.slice(0, Math.max(0, old.length - RUNS + 1))) {
    const run = path.join(screen, name);
    for (const file of [...fs.readFileSync(path.join(run, MINE), "utf8").split("\n"), MINE]) if (file) fs.rmSync(path.join(run, path.basename(file)), { force: true });
    if (!fs.readdirSync(run).length) fs.rmdirSync(run);
  }
  return path.join(screen, `${new Date().toISOString().replace(/[:.]/g, "-")}-${process.pid}`);
}

export async function checkApp({ targets, widths = [390, 1280], theme = "auto", out, open = false, anyway = false }) {
  const urls = targets.map(toUrl);
  if (open && !urls.every(isLocalAddress)) throw new Error("--open presses things on the page, so it works only on an address on this computer (localhost). Nothing was checked.");
  const axe = axeSource();
  const browser = await launchBrowser();
  try {
    const pages = [];
    for (const url of urls) {
      const folder = !out ? runFolder(url) : path.resolve(out, urls.length > 1 ? `${pages.length + 1}-${slug(url)}` : ".");
      const page = await checkPage(browser, url, { widths, theme, out: folder, open, anyway, axe });
      if (!out) fs.writeFileSync(path.join(folder, MINE), page.pictures.map((p) => path.basename(p)).join("\n"));
      pages.push(page);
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
