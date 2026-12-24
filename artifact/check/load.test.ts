// @vitest-environment jsdom
// The page checker's own logic with no browser: a page that did not load is never a pass, and large text is WCAG's.
// The runner gets a stand-in for Playwright; the rules run on jsdom. The real browser run is test.mjs.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkPages } from "./check.mjs";
import "./core.js";

type Rule = { rule: string; pass: boolean; count: number; items: { detail: string }[] };
type Check = ((doc: Document, o?: object) => Rule[]) & { RULES: string[] };
const orreryCheck = (globalThis as unknown as { orreryCheck: Check }).orreryCheck;

describe("a page that did not load does not pass", () => {
  type Goto = (url: string, nth: number) => { status: number } | null;
  const ok: Goto = () => ({ status: 200 });
  /** Playwright's surface as far as the runner uses it: page functions run here, in jsdom, against a clean result. */
  const browser = (goto: Goto, { triggers = 0, changed = 0, click = () => {}, dead = () => false } = {}) => {
    let nth = 0;
    const page = {
      url: () => "file:///page.html",
      goto: async (url: string) => {
        const r = goto(url, nth++);
        return r && { status: () => r.status, ok: () => r.status === 0 || (r.status >= 200 && r.status < 300) };
      },
      evaluate: async (f: string | ((arg: unknown) => unknown), arg?: unknown) => { if (dead()) throw new Error("Target crashed"); return typeof f === "string" ? undefined : f(arg); },
      keyboard: { press: async () => {} },
      locator: () => ({ click: async () => click() }),
      waitForTimeout: async () => {},
    };
    const clean = Object.assign(
      () => orreryCheck.RULES.map((rule) => ({ rule, pass: true, count: 0, items: [] })),
      {
        focus: () => null,
        popups: { visibleTriggers: () => [...document.body.children].slice(0, triggers), snapshot: () => {}, offscreen: () => [], shownSince: () => changed },
      },
    );
    vi.stubGlobal("orreryCheck", clean);
    vi.stubGlobal("orreryScreen", () => []);
    return { chromium: { launch: async () => ({ newContext: async () => ({ newPage: async () => page, close: async () => {} }), close: async () => {} }) } };
  };
  beforeEach(() => {
    document.body.innerHTML = "<p>Loans</p>";
    window.scrollTo = () => {};
  });
  afterEach(() => vi.unstubAllGlobals());
  const check = async (pw: object, o = {}) => (await checkPages(["page.html"], { pw, ...o } as never))[0];

  it("control: the same page passes when it loads", async () => {
    expect(await check(browser(ok))).toMatchObject({ pass: true, loadError: null });
    // Playwright gives no response for some addresses, and status 0 for a file.
    expect(await check(browser(() => null))).toMatchObject({ pass: true });
    expect(await check(browser(() => ({ status: 0 })))).toMatchObject({ pass: true });
    expect(await check(browser(ok, { triggers: 1, changed: 1 }))).toMatchObject({ pass: true });
  });

  it.each<[string, Goto, RegExp]>([
    ["the browser cannot open it", () => { throw new Error("net::ERR_FILE_NOT_FOUND at file:///page.html"); }, /ERR_FILE_NOT_FOUND/],
    ["the browser fails with no message", () => { throw new Error(""); }, /did not load/],
    ["the server answers 404", () => ({ status: 404 }), /answered 404/],
    ["the server answers 500", () => ({ status: 500 }), /answered 500/],
  ])("%s", async (_, goto, why) => {
    const page = await check(browser(goto));
    expect(page.pass).toBe(false);
    expect(page.loadError).toMatch(why);
  });

  it("only one theme and width of the four loads", async () => {
    const page = await check(browser((_, nth) => { if (nth) throw new Error("net::ERR_CONNECTION_REFUSED"); return { status: 200 }; }));
    expect(page).toMatchObject({ pass: false, loadError: "net::ERR_CONNECTION_REFUSED" });
  });

  it("nothing is drawn on it", async () => {
    document.body.innerHTML = "<div></div>";
    expect(await check(browser(ok))).toMatchObject({ pass: false, loadError: expect.stringMatching(/nothing is drawn/) });
  });

  it("it does not come back after a click changed it", async () => {
    const goto: Goto = (_, nth) => { if (nth >= 4) throw new Error("net::ERR_ABORTED"); return { status: 200 }; };
    expect(await check(browser(goto, { triggers: 1, changed: 1 }))).toMatchObject({ pass: false, loadError: "net::ERR_ABORTED" });
  });

  it("a click crashes the tab", async () => {
    let crashed = false;
    const goto: Goto = () => { if (crashed) throw new Error("Page crashed"); return { status: 200 }; };
    const pw = browser(goto, { triggers: 1, click: () => { crashed = true; throw new Error("Target crashed"); }, dead: () => crashed });
    expect(await check(pw)).toMatchObject({ pass: false, loadError: "Page crashed" });
  });

  it("no theme or no width was asked for", async () => {
    expect((await check(browser(ok), { widths: [] })).pass).toBe(false);
    expect((await check(browser(ok), { themes: [] })).pass).toBe(false);
  });
});

describe("contrast: large text is 24px, or 18.66px bold (18pt and 14pt, WCAG 1.4.3)", () => {
  beforeEach(() => {
    Element.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, right: 100, bottom: 20, width: 100, height: 20 }) as DOMRect;
  });
  /** Whether text passes at this size and weight, gray on white. */
  const passes = (gray: number, size: string, weight: number) => {
    document.body.innerHTML = `<p style="color: rgb(${gray}, ${gray}, ${gray}); font-size: ${size}; font-weight: ${weight}">Loans a day</p>`;
    return orreryCheck(document).find((r) => r.rule === "contrast")!.pass;
  };
  const AT_3_5 = 138; // 3.45:1 on white: enough for large text, not for body text
  const AT_2_8 = 154; // 2.81:1: enough for neither

  it.each([
    ["24px", 400],
    ["32px", 400],
    ["18.67px", 700],
    ["20px", 800],
  ])("%s at %i is large: 3:1 is enough, less is not", (size, weight) => {
    expect(passes(AT_3_5, size, weight)).toBe(true);
    expect(passes(AT_2_8, size, weight)).toBe(false);
  });
  it.each([
    ["14px", 700],
    ["18px", 400],
    ["18px", 700],
    ["18.5px", 700],
    ["20px", 400],
    ["20px", 600],
    ["23.5px", 400],
  ])("%s at %i is not: it needs 4.5:1", (size, weight) => {
    expect(passes(AT_3_5, size, weight)).toBe(false);
    expect(passes(117, size, weight)).toBe(true); // 4.61:1
  });
});
