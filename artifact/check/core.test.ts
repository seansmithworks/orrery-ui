// @vitest-environment jsdom
// The page checker's judgment (core.js) with no browser: jsdom computes the styles, and boxes come from a data-box attribute because
// jsdom lays nothing out. test.mjs runs the same rules in Chromium on whole pages. This holds the edges written below and no others: what
// a browser computes and jsdom does not (a color in lab, a backdrop filter, a layout) is handed over by hand or left to test.mjs. Titles open
// with the registry id of the rule they hold.
import { Color } from "three";
import { beforeEach, describe, expect, it } from "vitest";
import "./core.js";

type Item = { selector: string; detail: string };
type Rule = { rule: string; pass: boolean; count: number; items: Item[] };
type Core = {
  (doc: Document, opts?: object): Rule[];
  RULES: string[];
  focus(doc: Document, el?: Element): { ring: boolean; ok?: boolean; ratio?: number; unknown?: boolean } | null;
  popups: { snapshot(doc: Document): void; shownSince(doc: Document): number; offscreen(doc: Document, gutter?: number): Item[]; visibleTriggers(doc: Document): Element[] };
};
const core = (globalThis as unknown as { orreryCheck: Core }).orreryCheck;

// A small baseline: names and roles as in snapshot/tokens.json, values picked so each is told apart.
const TOKENS = {
  page: { light: "#ffffff", dark: "#000000" },
  "layer-1": { light: "#f5f5f7", dark: "#161617" },
  "layer-2": { light: "#e8e8ed", dark: "#262627" },
  line: { light: "#d2d2d7", dark: "#3a3a3c" },
  text: { light: "#1d1d1f", dark: "#f5f5f7" },
  "text-muted": { light: "#6e6e73", dark: "#a1a1a6" },
  accent: { light: "{text}", dark: "{text}" },
};
const BRANDED = { ...TOKENS, accent: { light: "#1f5f8b" }, "on-accent": { light: "#fffffe" } };

const box = (e: Element) => (e.getAttribute("data-box") ?? "10 10 100 20").split(" ").map(Number);
Element.prototype.getBoundingClientRect = function () {
  const [x, y, w, h] = box(this);
  return { x, y, left: x, top: y, width: w, height: h, right: x + w, bottom: y + h, toJSON() {} } as DOMRect;
};
// jsdom has no canvas; core.js reads that as a color it cannot parse.
HTMLCanvasElement.prototype.getContext = () => null;
const view = (width: number, scroll = width) => {
  Object.defineProperty(window, "innerWidth", { value: width, configurable: true });
  Object.defineProperty(document.documentElement, "scrollWidth", { value: scroll, configurable: true });
};

// The page's plain ground: ink on every element, and no shadow (jsdom computes an unset box-shadow as "currentcolor none"). It is handed
// over as head.py's block, so its literals are not the page's own.
const BASE = "html { color: rgb(29, 29, 31); } html, body, body * { box-shadow: none; }";

function run(body: string, { css = "", theme = "light", tokens = TOKENS as object, ...opts }: { css?: string; theme?: string; tokens?: object; brand?: boolean; headBlocks?: string[] } = {}) {
  document.documentElement.setAttribute("data-theme", theme);
  document.head.innerHTML = `<style>${BASE}</style>${css && `<style>${css}</style>`}`;
  document.body.innerHTML = body;
  return Object.fromEntries(core(document, { tokens, ...opts, headBlocks: [BASE, ...(opts.headBlocks ?? [])] }).map((r) => [r.rule, r]));
}
const fails = (rule: string, body: string, opts = {}) => {
  const r = run(body, opts)[rule];
  const said = r.items.filter((i) => !i.detail.startsWith("warning:")).map((i) => i.detail);
  expect(r.pass, `${rule} pass and count disagree on ${body}`).toBe(r.count === 0);
  return r.pass ? [] : said;
};
const caught = (rule: string, body: string, opts = {}) => expect(fails(rule, body, opts), `${rule} missed ${body}`).not.toEqual([]);
const clean = (rule: string, body: string, opts = {}) => expect(fails(rule, body, opts), `${rule} flagged ${body}`).toEqual([]);

// Some values Chrome computes and jsdom drops. Inside this, an element's data-computed="property: value" is what the browser says it has.
function asChrome(fn: () => void) {
  const computed = window.getComputedStyle;
  window.getComputedStyle = (el, pe) => new Proxy(computed.call(window, el, pe), {
    get(s, k) {
      const [, name, value] = /^(\w+): (.*)$/.exec((!pe && el.getAttribute("data-computed")) || "") ?? [];
      const v = k === name ? value : s[k as never] as unknown;
      return typeof v === "function" ? v.bind(s) : v;
    },
  });
  try { fn(); } finally { window.getComputedStyle = computed; }
}

beforeEach(() => view(1280));

describe("page checker core", () => {
  it("returns one result per rule, and a page of tokens passes them all", () => {
    const r = run(`<main style="background-color: var(--page)"><h1>Ship it</h1><p>Plain text.</p></main>`);
    expect(Object.keys(r)).toEqual(core.RULES);
    expect(Object.values(r).filter((x) => !x.pass)).toEqual([]);
  });

  it("[contrast-aa-page] text needs 4.5:1, and 3:1 only from 24px, or from 18.66px at weight 700", () => {
    // Greys on white: #767676 is 4.54, #777777 is 4.48, #949494 is 3.03, #969696 is 2.96.
    const p = (color: string, px: number, weight = 400) => `<p style="color: ${color}; font-size: ${px}px; font-weight: ${weight}">Text</p>`;
    for (const ok of [p("#767676", 11), p("#767676", 16), p("#949494", 24), p("#949494", 48), p("#949494", 18.66, 700), p("#949494", 19, 800)]) clean("contrast", ok);
    for (const bad of [p("#777777", 11), p("#777777", 16), p("#949494", 14, 700), p("#949494", 18), p("#949494", 18.5, 700), p("#949494", 20, 600), p("#949494", 23.9), p("#969696", 24), p("#969696", 48), p("#969696", 18.66, 700)]) caught("contrast", bad);
  });

  it("[contrast-aa-page] a see-through text color, an opacity and a translucent layer are composited before measuring", () => {
    caught("contrast", `<p style="color: rgba(0, 0, 0, 0.4); font-size: 16px">Text</p>`);
    caught("contrast", `<p style="color: #000000; opacity: 0.4; font-size: 16px">Text</p>`);
    caught("contrast", `<div style="opacity: 0.6"><div style="opacity: 0.6"><p style="color: #000000; font-size: 16px">Text</p></div></div>`);
    caught("contrast", `<div style="background-color: #000000"><div style="background-color: rgba(255, 255, 255, 0.1)"><p style="color: #000000; font-size: 16px">Text</p></div></div>`);
    clean("contrast", `<div style="background-color: #000000"><p style="color: #ffffff; font-size: 16px">Text</p></div>`);
    // Half-white over black is a mid grey: judged as white it would pass this grey text, as black it would pass white text.
    const veil = (color: string) => `<div style="background-color: #000000"><div style="background-color: rgba(255, 255, 255, 0.6)"><p style="color: ${color}; font-size: 16px">Text</p></div></div>`;
    caught("contrast", veil("#6e6e73"));
    caught("contrast", veil("#ffffff"));
    clean("contrast", veil("#000000"));
    for (const tag of ["button", "a", "label", "h2", "li", "footer", "nav", "small"]) caught("contrast", `<${tag} style="color: #eeeeee; font-size: 16px">Text</${tag}>`);
    caught("contrast", `<p aria-hidden="true" style="color: #eeeeee">Text</p>`);
    // The registry statement: disabled text, SVG text and text on an image or gradient are skipped.
    clean("contrast", `<button disabled style="color: #eeeeee">Save</button>`);
    clean("contrast", `<div style="background-image: linear-gradient(red, blue)"><p style="color: #eeeeee">Text</p></div>`);
  });

  it("[contrast-aa-page] the dark theme is measured on the dark page", () => {
    caught("contrast", `<p style="color: #1d1d1f; font-size: 16px">Text</p>`, { theme: "dark" });
    clean("contrast", `<p style="color: #f5f5f7; font-size: 16px">Text</p>`, { theme: "dark" });
  });

  it("[focus-ring-contrast-page] a focus ring needs 3:1 on the surface around it; no ring is reported as none", () => {
    document.elementFromPoint = () => document.body;
    const ring = (outline: string, extra = "") => {
      run(`<button style="outline: ${outline}; ${extra}">Save</button>`, { css: ":root { --page: #ffffff; }" });
      return core.focus(document, document.querySelector("button")!)!;
    };
    expect(ring("2px solid #949494", "outline-offset: 2px")).toMatchObject({ ring: true, ok: true });
    expect(ring("2px solid #969696", "outline-offset: 2px")).toMatchObject({ ring: true, ok: false });
    expect(ring("2px solid rgba(0, 0, 0, 0.3)", "outline-offset: 2px")).toMatchObject({ ring: true, ok: false });
    expect(ring("0px none #000000")).toMatchObject({ ring: false });
    // One side on a dark surface is enough to lose a dark ring there.
    document.elementFromPoint = (x) => document.querySelector(x > 110 ? "aside" : "body")!;
    run(`<button style="outline: 2px solid #1d1d1f; outline-offset: 2px" data-box="50 50 60 40">Save</button><aside style="background-color: #000000"></aside>`, { css: ":root { --page: #ffffff; }" });
    expect(core.focus(document, document.querySelector("button")!)).toMatchObject({ ring: true, ok: false });
  });

  it("[accent-branded-pages] a rendered color that is no token fails on text, fill, border, outline, svg and pseudo-element text", () => {
    for (const s of ["color: #123456", "background-color: #123456", "border: 1px solid #123456", "border-left: 1px solid #123456", "outline: 2px solid #123456", "color: #211d1f", "color: #1d211f", "color: #1d1d23", "color: rgba(29, 29, 31, 0.5)"]) caught("token-colors", `<p style="${s}">Text</p>`);
    for (const tag of ["path", "circle", "rect", "line", "polyline", "polygon", "ellipse", "text", "use"]) for (const s of ["fill: #123456; stroke: none", "fill: none; stroke: #123456; stroke-width: 2px", "fill: #1d1d1f; stroke: #123456; stroke-width: 0.5px"]) caught("token-colors", `<svg><${tag} style="${s}"/></svg>`);
    for (const s of ["fill: #1d1d1f; stroke: #1d1d1f; stroke-width: 2px", "fill: none; stroke: none", "fill: none; stroke: #123456; stroke-width: 0px", "fill: url(#g); stroke: url(#g); stroke-width: 2px"]) clean("token-colors", `<svg><path style="${s}"/></svg>`);
    for (const d of ["color: #123456", "background-color: #123456"]) caught("token-colors", `<p class="q">Text</p>`, { css: `.q::before { content: "New"; ${d}; }` });
    for (const s of ["color: #1d1d1f", "background-color: #f5f5f7", "border: 1px solid #d2d2d7", "background-color: transparent"]) clean("token-colors", `<p style="${s}">Text</p>`);
  });

  it("[accent-branded-pages] on a branded page the accent is only a button fill, and the ink on it only its label", () => {
    const o = { tokens: BRANDED, brand: true };
    const css = ".os-button { background-color: rgb(31, 95, 139); } .os-button, .os-button * { color: rgb(255, 255, 254); }";
    clean("token-colors", `<button class="os-button">Save</button>`, { ...o, css });
    for (const s of ["background-color: #1f5f8b", "color: #1f5f8b", "border: 1px solid #1f5f8b"]) caught("token-colors", `<div style="${s}">Text</div>`, { ...o, css });
  });

  it("a page whose own tokens differ from the baseline fails, and no exemption covers it", () => {
    caught("token-colors", `<p>Text</p>`, { css: ":root { --layer-1: #123456; }" });
    clean("token-colors", `<p>Text</p>`, { css: ":root { --layer-1: #f5f5f7; }" });
  });

  it("literal-values reads every color form and a hand-written shadow, in a style block and a style attribute", () => {
    const LITERALS = ["color: #fff", "color: #ffff", "color: #1d1d1f", "color: #1d1d1fff", "background: rgb(1 2 3)", "background: rgba(0, 0, 0, .5)", "color: hsl(0 0% 0%)", "color: hwb(0 0% 0%)", "color: lab(50% 0 0)", "color: lch(50% 0 0)", "color: oklab(0.5 0 0)", "color: oklch(0.5 0 0)", "color: color(display-p3 1 0 0)", "border: 1px solid red", "color: RebeccaPurple", "color: var(--text, #000)", "box-shadow: 0 1px 2px var(--line)"];
    for (const d of LITERALS) {
      caught("literal-values", `<p style="${d}">Text</p>`);
      caught("literal-values", `<p>Text</p>`, { css: `.x { ${d}; }` });
    }
    for (const d of ["color: var(--text)", "box-shadow: none", "box-shadow: var(--shadow-lift)", "font-family: Red Hat", "content: 'red #fff'", "animation: red 1s", "background: url(red.png#fff)", "color: transparent", "color: currentColor"]) clean("literal-values", `<p style="${d}">Text</p>`);
  });

  it("literal-values skips only the token block head.py wrote, whole", () => {
    const head = ":root { --page: #ffffff; }";
    clean("literal-values", "<p>Text</p>", { css: `/* note */ ${head}`, headBlocks: [head] });
    caught("literal-values", "<p>Text</p>", { css: `${head} .x { color: #fff; }`, headBlocks: [head] });
    caught("literal-values", "<p>Text</p>", { css: head });
  });

  it("one-shadow allows the one lifted panel in light and nothing else", () => {
    const lift = `<div class="os-decisions os-lift" style="box-shadow: 0px 1px 2px rgb(0, 0, 0)">Panel</div>`;
    clean("one-shadow", lift);
    caught("one-shadow", lift, { theme: "dark" });
    caught("one-shadow", lift + lift);
    asChrome(() => {
      caught("one-shadow", `<div data-computed="backdropFilter: blur(4px) drop-shadow(rgb(0, 0, 0) 0px 1px 2px)">Panel</div>`);
      caught("one-shadow", lift.replace("<div", `<div data-computed="backdropFilter: drop-shadow(rgb(0, 0, 0) 0px 1px 2px)"`));
      clean("one-shadow", `<div data-computed="backdropFilter: blur(4px)">Panel</div>`);
    });
    for (const s of ["box-shadow: 0px 1px 2px rgb(0, 0, 0)", "text-shadow: 0px 1px 2px rgb(0, 0, 0)", "filter: drop-shadow(0px 1px 2px black)", "box-shadow: 0px 0px 0px 3px rgb(210, 210, 215)", "box-shadow: 0px 0px 0px 1px rgb(1, 2, 3)", "box-shadow: 0px 0px 6px 1px rgb(210, 210, 215)", "box-shadow: 0px 2px 0px 0px rgb(210, 210, 215)"]) caught("one-shadow", `<div style="${s}">Panel</div>`);
    clean("one-shadow", `<div style="box-shadow: 0px 0px 0px 1px rgb(210, 210, 215)">Panel</div>`);
  });

  it("muted-on-layer2 fails muted text on layer-2, inherited or direct, and passes it on layer-1", () => {
    caught("muted-on-layer2", `<div style="background-color: #e8e8ed"><section><p style="color: #6e6e73">Text</p></section></div>`);
    clean("muted-on-layer2", `<div style="background-color: #f5f5f7"><p style="color: #6e6e73">Text</p></div>`);
    clean("muted-on-layer2", `<div style="background-color: #e8e8ed"><p style="color: #1d1d1f">Text</p></div>`);
  });

  it("[no-edge-bands] a side border 2px or wider with the others at most half as wide fails on either side; an even frame passes", () => {
    for (const s of ["border-left: 2px solid #1d1d1f", "border-left: 4px solid #1d1d1f", "border-right: 3px solid #1d1d1f", "border: 1px solid #d2d2d7; border-left: 2px solid #1d1d1f", "border: 4px solid transparent; border-left-color: #1d1d1f", "background-image: linear-gradient(90deg, rgb(0, 0, 0) 4px, rgba(0, 0, 0, 0) 4px)"]) caught("no-edge-bands", `<blockquote style="${s}">Text</blockquote>`);
    for (const s of ["border: 2px solid #1d1d1f", "border-left: 1px solid #1d1d1f", "border: 2px solid #1d1d1f; border-left: 3px solid #1d1d1f", "border-top: 4px solid #1d1d1f", "border-left: 4px solid transparent"]) clean("no-edge-bands", `<blockquote style="${s}">Text</blockquote>`);
    const bar = (w: number, x = 10) => `<div data-box="10 10 300 100"><i style="position: absolute; width: ${w}px; height: 100px; background-color: #1d1d1f" data-box="${x} 10 ${w} 100"></i></div>`;
    for (const w of [2, 4, 6]) { caught("no-edge-bands", bar(w)); caught("no-edge-bands", bar(w, 310 - w)); }
    for (const pe of ["before", "after"]) {
      const at = (d: string) => ({ css: `.q::${pe} { content: ""; position: absolute; ${d} }` });
      caught("no-edge-bands", `<div class="q">Text</div>`, at("border-left: 4px solid #1d1d1f;"));
      caught("no-edge-bands", `<div class="q">Text</div>`, at("border-right: 4px solid #1d1d1f;"));
      for (const side of ["left", "right"]) caught("no-edge-bands", `<div class="q">Text</div>`, at(`${side}: 0px; width: 3px; height: 20px; background-color: #1d1d1f;`));
      clean("no-edge-bands", `<div class="q">Text</div>`, at("left: 0px; width: 3px; height: 4px; background-color: #1d1d1f;"));
    }
    clean("no-edge-bands", bar(8));
    clean("no-edge-bands", bar(4, 150));
  });

  it("no-emoji-icons reads text, labels and icon elements, and passes legal marks and arrows", () => {
    const party = String.fromCodePoint(0x1f389);
    for (const b of [`<p>Done ${party}</p>`, `<button aria-label="${party}">Go</button>`, `<img alt="${party}">`, `<input placeholder="${party}">`, `<svg><text>${party}</text></svg>`, `<i class="icon-check"></i>`, `<span style="font-family: 'Material Symbols'">check</span>`]) caught("no-emoji-icons", b);
    caught("no-emoji-icons", `<p class="q">Done</p>`, { css: `.q::after { content: "${party}"; }` });
    clean("no-emoji-icons", "<p>\u00a9 2026 Orrery\u2122 \u2192</p>");
  });

  it("fits-window fails a page that scrolls sideways at phone width, or hides what sticks out", () => {
    view(375, 420);
    caught("fits-window", `<div data-box="0 0 420 20">Wide</div>`);
    view(375);
    clean("fits-window", `<div data-box="0 0 375 20">Fits</div>`);
    caught("fits-window", `<div data-box="0 0 420 20">Wide</div>`, { css: "body { overflow-x: hidden; }" });
    clean("fits-window", `<div style="overflow-x: auto" data-box="0 0 375 20"><table data-box="0 0 800 20"></table></div>`, { css: "body { overflow-x: hidden; }" });
  });

  it("fits-window: an opened popup sits 8px inside the window on every side", () => {
    view(375);
    Object.defineProperty(window, "innerHeight", { value: 800, configurable: true });
    const open = (b: string, style = "position: fixed") => {
      run("<main></main>");
      core.popups.snapshot(document);
      document.querySelector("main")!.innerHTML = `<div style="${style}" data-box="${b}">Menu</div>`;
      return core.popups.offscreen(document, 8).length;
    };
    expect(open("8 8 359 784")).toBe(0);
    for (const b of ["4 100 100 100", "300 100 71 100", "100 4 100 100", "100 700 100 96"]) expect(open(b), b).toBe(1);
    expect(open("300 100 71 100", "position: absolute")).toBe(1);
    expect(open("0 0 375 800"), "a full-window scrim").toBe(0);
  });

  it("the runner is handed every visible control that can open something, and no disabled or submitting one", () => {
    const at = (html: string) => { run(html); return core.popups.visibleTriggers(document).length; };
    expect(at(`<button>Plain</button><a aria-haspopup="menu">Menu</a><a aria-haspopup="true">Any</a><a aria-haspopup="dialog">Dialog</a><i aria-expanded="false">Closed</i><details><summary>More</summary></details>`)).toBe(6);
    expect(at(`<button disabled>Off</button><form><button>Send</button></form><a aria-haspopup="false">Link</a><i aria-expanded="true">Open</i><a aria-haspopup="menu" data-box="0 0 0 0">Hidden</a>`)).toBe(0);
    expect(at("<button>One</button>".repeat(30) + `<a aria-haspopup="menu">Menu</a>`.repeat(50))).toBe(25 + 40);
  });

  it("an exemption covers only the three rules it may, with a reason, on a small host, five at most", () => {
    const swatch = (attrs: string, extra = "") => `<div ${attrs}><p style="color: #123456">Text</p></div>${extra}`;
    const why = `data-orrery-why="user supplied swatch color shown as is"`;
    clean("token-colors", swatch(`data-orrery-exempt="token-colors" ${why}`));
    caught("token-colors", swatch(`data-orrery-exempt="contrast" ${why}`));
    caught("token-colors", swatch(`data-orrery-exempt="token-colors"`));
    for (const short of ["ok", "a b c d", "usersuppliedswatchcolor"]) caught("token-colors", swatch(`data-orrery-exempt="token-colors" data-orrery-why="${short}"`));
    caught("token-colors", swatch(`data-orrery-exempt="token-colors" ${why} data-box="0 0 1280 800"`));
    for (const tag of ["main", "article"]) caught("token-colors", `<${tag} data-orrery-exempt="token-colors" ${why}><p style="color: #123456">Text</p></${tag}>`);
    // A refused exemption hides nothing: the color it was meant to cover is still listed.
    expect(fails("token-colors", swatch(`data-orrery-exempt="token-colors"`)).join("\n")).toMatch(/is not a token[\s\S]*exemption refused/);
    caught("no-emoji-icons", swatch(`data-orrery-exempt="no-emoji-icons" ${why}`));
    const host = `<div data-orrery-exempt="token-colors" ${why}></div>`;
    clean("token-colors", host.repeat(5));
    caught("token-colors", host.repeat(6));
  });

  it("[contrast-aa-page] text in any control is measured, and an element that shows no text is not", () => {
    const pale = `style="color: #eeeeee; font-size: 16px"`;
    for (const b of [`<select ${pale}><option>A</option></select>`, `<textarea ${pale}></textarea>`, `<input ${pale} value="a">`, `<input type="email" ${pale}>`, `<input type="submit" ${pale}>`, `<button ${pale}></button>`]) { caught("contrast", b); caught("token-colors", b); }
    for (const type of ["checkbox", "radio", "hidden", "range", "file", "color", "image"]) clean("contrast", `<input type="${type}" ${pale}>`);
    for (const tag of ["video", "canvas", "object"]) clean("contrast", `<${tag} ${pale}>Fallback</${tag}>`);
    clean("contrast", `<p ${pale}> </p><p ${pale}><b style="color: #1d1d1f">Text</b></p>`);
    clean("contrast", `<fieldset disabled><button ${pale}>Save</button></fieldset>`);
    // Text for screen readers only: 1px, or parked off the left edge.
    for (const at of ["0 0 1 1", "0 0 1 20", "0 0 100 1", "-999 0 100 20"]) clean("contrast", `<p ${pale} data-box="${at}">Text</p>`);
    caught("contrast", `<p ${pale} data-box="0 0 2 2">Text</p>`);
  });

  it("what the browser does not show is not judged, by any rule", () => {
    const shown = Element.prototype as unknown as { checkVisibility?: (o: object) => boolean };
    shown.checkVisibility = function (this: Element, o: { visibilityProperty?: boolean }) { return !!o.visibilityProperty && !this.closest("[data-hidden]"); };
    const party = String.fromCodePoint(0x1f389);
    const bad = (attr: string) => `<div ${attr} style="color: #123456; border-left: 4px solid #123456">Text ${party}</div>`;
    try {
      const seen = run(bad("")), hidden = run(bad("data-hidden"));
      for (const rule of ["token-colors", "no-edge-bands", "no-emoji-icons"]) expect([seen[rule].pass, hidden[rule].pass], rule).toEqual([false, true]);
      view(375);
      const wide = (attr: string) => `<div ${attr} data-box="0 0 420 20">Wide</div>`, clip = { css: "body { overflow-x: hidden; }" };
      caught("fits-window", wide(""), clip);
      clean("fits-window", wide("data-hidden"), clip);
      run("<button data-hidden>One</button><button>Two</button>");
      expect(core.popups.visibleTriggers(document).map((e) => e.textContent)).toEqual(["Two"]);
      run("<main></main>");
      core.popups.snapshot(document);
      document.querySelector("main")!.innerHTML = `<div data-hidden style="position: fixed" data-box="0 0 50 50">a</div>`;
      expect([core.popups.offscreen(document).length, core.popups.shownSince(document)]).toEqual([0, 0]);
    } finally { delete shown.checkVisibility; }
    // No box, no fill to see; its text still counts, since a zero-size box can overflow.
    clean("token-colors", `<div style="background-color: #123456; border: 1px solid #123456" data-box="0 0 0 20"></div><div style="background-color: #123456" data-box="0 0 100 0"></div>`);
    caught("token-colors", `<div style="color: #123456" data-box="0 0 0 0">Text</div>`);
  });

  it("[accent-branded-pages] every side of a border counts when it is drawn, and a color one step off a token is still that token", () => {
    for (const side of ["top", "right", "bottom", "left"]) {
      caught("token-colors", `<p style="border-${side}: 1px solid #123456">Text</p>`);
      for (const off of ["1px none", "1px hidden", "0px solid"]) clean("token-colors", `<p style="border-${side}: ${off} #123456">Text</p>`);
    }
    for (const off of ["2px none", "0px solid"]) clean("token-colors", `<p style="outline: ${off} #123456">Text</p>`);
    // Rounding in the browser moves a channel by one, never by two.
    for (const near of ["rgb(30, 30, 32)", "rgb(28, 28, 30)", "#1d1d1f", "#1D1D1F", "rgba(29, 29, 31, 0.99)"]) clean("token-colors", `<p style="color: ${near}">Text</p>`);
    for (const far of ["rgb(31, 29, 31)", "rgb(29, 31, 31)", "rgb(29, 29, 33)", "rgba(29, 29, 31, 0.97)"]) caught("token-colors", `<p style="color: ${far}">Text</p>`);
    caught("token-colors", "<p>Text</p>", { css: "html { background-color: #123456; }" });
    // A pseudo-element with nothing in it is not drawn.
    for (const d of [`content: none`, `content: normal`, `content: ""; display: none`]) clean("token-colors", `<p class="q">Text</p>`, { css: `.q::before { ${d}; background-color: #123456; }` });
  });

  it("[accent-branded-pages] the accent on a branded button is only its fill, and its ink only words on it", () => {
    const ACCENT = "#1f5f8b", INK = "#ffe9c7", o = { tokens: { ...BRANDED, "on-accent": { light: INK } }, brand: true };
    for (const s of [`border: 1px solid ${ACCENT}`, `color: ${ACCENT}`, `outline: 2px solid ${ACCENT}`, `background-color: ${INK}`, `border: 1px solid ${INK}`]) caught("token-colors", `<button class="os-button" style="${s}">Save</button>`, o);
    caught("token-colors", `<p style="color: ${INK}">Text</p>`, o);
    caught("token-colors", `<p style="background-color: ${ACCENT}"></p>`, o);
    clean("token-colors", `<button class="os-button" style="background-color: ${ACCENT}; color: ${INK}"><span style="color: ${INK}">Save</span></button>`, o);
    // A brand whose accent is one of the locked tokens may use that token anywhere, and an unbranded page has no such roles.
    clean("token-colors", `<p style="background-color: #1d1d1f; color: #f5f5f7">Text</p>`, { ...o, tokens: { ...BRANDED, accent: { light: "{text}" }, "on-accent": { light: "#f5f5f7" } } });
    clean("token-colors", `<p style="background-color: ${ACCENT}; color: ${INK}">Text</p>`, { tokens: o.tokens });
  });

  it("the theme is the page's data-theme, or the system's when it names none", () => {
    const only = `<p style="background-color: #161617; color: #f5f5f7">Text</p>`; // layer-1 in dark, no token in light
    const media = window.matchMedia;
    try {
      for (const dark of [true, false]) {
        window.matchMedia = ((q: string) => ({ matches: dark && q.includes("dark") })) as typeof window.matchMedia;
        expect(fails("token-colors", only, { theme: "auto" }).length > 0, `system ${dark ? "dark" : "light"}`).toBe(!dark);
        caught("token-colors", only, { theme: "light" });
        clean("token-colors", only, { theme: "dark" });
      }
    } finally { window.matchMedia = media; }
  });

  it("literal-values reads a style block to its end: strings, urls, nested rules and an unclosed last line", () => {
    const n = (css: string) => run("<p>Text</p>", { css })["literal-values"].count;
    for (const css of [
      `.a::after { content: "}"; color: #fff; }`, `.a::after { content: ';{'; color: #fff }`, `.a::after { content: "\\"}"; color: #fff; }`, `.a { background: url(data:image/svg+xml;utf8,a); color: #fff; }`,
      `@media (max-width: 600px) { .a { color: #fff; } }`, `@media print { .a { margin: 0 } } .b { color: #fff }`, `/* a { */ .a { color: #fff; }`, `.a { COLOR: #FFF; }`, `.a { color: RGB(0 0 0); }`, `.a { color: #fff`,
      `.a { -webkit-box-shadow: 0 1px 2px var(--line); }`, `.a { background: URL(a.png) #fff; }`, `.a { border-image: url(red.png) red; }`,
    ].filter((c) => c !== ".a { color: #fff")) expect(n(css), css).toBe(1);
    expect(n(".a { color: #fff; background: rgb(1 2 3); border: 1px solid red; }")).toBe(3);
    for (const css of [`.a::after { content: "a; color: #fff; b"; }`, `.a::after { content: "\\"#fff"; }`, `/* .a { color: #fff; } */`, `.a { box-shadow: inherit; }`, `.a { box-shadow: initial; }`, `.a { box-shadow: UNSET; }`, `.a { color: rgb(var(--c)); }`, `.a { background: url("red#fff.png"); }`, `.a { font: 14px Red; list-style-type: red; grid-area: red; }`]) expect(n(css), css).toBe(0);
    const names = Object.keys(Color.NAMES);
    expect(names.filter((c) => run(`<p style="border-color: ${c}">Text</p>`)["literal-values"].pass)).toEqual([]);
  });

  it("one-shadow reads every layer of a shadow, and only a hairline in the line color is none", () => {
    const LINE = "rgb(210, 210, 215)", hair = `0px 0px 0px 1px ${LINE}`;
    const at = (v: string, cls = "") => `<div class="${cls}" style="box-shadow: ${v}">Panel</div>`;
    for (const v of [hair, `0px 0px 0px 2px ${LINE}`, `${hair}, ${hair}`]) clean("one-shadow", at(v));
    for (const v of [`${hair}, 0px 1px 2px rgb(0, 0, 0)`, `0px 1px 2px rgb(0, 0, 0), ${hair}`, `1px 0px 0px 1px ${LINE}`, `0px 1px 0px 1px ${LINE}`, `0px 0px 1px 1px ${LINE}`]) caught("one-shadow", at(v));
    // The lift is a box-shadow on the decisions panel; another shadow on it, or the lift anywhere else, is not.
    const drop = "0px 1px 2px rgb(0, 0, 0)";
    for (const cls of ["os-lift", "os-decisions", ""]) caught("one-shadow", at(drop, cls));
    caught("one-shadow", `<div class="os-decisions os-lift" style="text-shadow: ${drop}">Panel</div>`);
    caught("one-shadow", `<div class="os-decisions os-lift" style="box-shadow: ${drop}; filter: drop-shadow(0px 1px 2px black)">Panel</div>`);
    clean("one-shadow", `<div style="filter: blur(2px)">Panel</div>`);
  });

  it("[no-edge-bands] a bar painted or pinned down either side fails, whichever way it is written", () => {
    const paint = (g: string) => `<blockquote style="background-image: ${g}">Text</blockquote>`;
    const INK = "rgb(0, 0, 0)", NONE = "rgba(0, 0, 0, 0)";
    for (const dir of ["to right", "to left", "90deg", "-90deg", "270deg"]) for (const w of [2, 6]) caught("no-edge-bands", paint(`linear-gradient(${dir}, ${INK} ${w}px, ${NONE} ${w}px)`));
    asChrome(() => { for (const g of [`${INK} 0px 4px, ${NONE} 0px`, `${INK} 0 4px, ${NONE} 0`, `${NONE} calc(100% - 4px), ${INK} 0px`]) caught("no-edge-bands", `<blockquote data-computed="backgroundImage: linear-gradient(90deg, ${g})">Text</blockquote>`); });
    for (const g of [`linear-gradient(180deg, ${INK} 4px, ${NONE} 4px)`, `linear-gradient(90deg, ${INK} 8px, ${NONE} 8px)`, `linear-gradient(90deg, ${INK}, ${NONE})`, `linear-gradient(90deg, ${INK} 2px, ${NONE} 5px)`, "none"]) clean("no-edge-bands", paint(g));
    const bar = (css: string, at: string) => `<div data-box="10 10 300 100"><i style="${css}" data-box="${at}"></i></div>`;
    const ink = "background-color: #1d1d1f; width: 4px";
    for (const pos of ["absolute", "fixed"]) caught("no-edge-bands", bar(`position: ${pos}; ${ink}; height: 100px`, "10 10 4 100"));
    caught("no-edge-bands", bar(`position: absolute; ${ink}; height: 60px`, "10 10 4 60"));
    clean("no-edge-bands", bar(`position: absolute; ${ink}; height: 50px`, "10 10 4 50"));
    clean("no-edge-bands", bar(`position: static; ${ink}; height: 100px`, "10 10 4 100"));
    clean("no-edge-bands", bar(`position: absolute; background-color: transparent; width: 4px; height: 100px`, "10 10 4 100"));
    clean("no-edge-bands", bar(`position: absolute; background-color: #1d1d1f; width: 1px; height: 100px`, "10 10 1 100"));
    // As a pseudo-element: pinned to one side is a band, stretched across or set inside is not.
    const pseudo = (d: string) => ({ css: `.q::before { content: ""; position: absolute; width: 3px; height: 20px; background-color: #1d1d1f; ${d} }` });
    for (const d of ["left: 0px; right: auto;", "left: auto; right: 0px;", "left: 0px; right: 97px;", "left: 97px; right: 0px;", "left: 1px;"]) caught("no-edge-bands", `<div class="q">Text</div>`, pseudo(d));
    for (const d of ["left: 12px;", "right: 12px;", "left: 0px; background-color: transparent;", "left: 0px; position: static;", "left: 0px; content: none;", "left: 0px; width: 8px;"]) clean("no-edge-bands", `<div class="q">Text</div>`, pseudo(d));
    // Three sides thinner than half is a band, more than half is a frame.
    for (const [side, rest, band] of [[4, 2, true], [4, 3, false], [3, 1, true], [2, 1, true]] as const) (band ? caught : clean)("no-edge-bands", `<blockquote style="border: ${rest}px solid #1d1d1f; border-left-width: ${side}px">Text</blockquote>`);
    caught("no-edge-bands", `<blockquote style="border: 4px none #1d1d1f; border-left-style: solid">Text</blockquote>`);
  });

  it("no-emoji-icons reads every label an element can carry, and an svg in a button is a warning, not a failure", () => {
    const party = String.fromCodePoint(0x1f389);
    for (const b of [`<p title="${party}">Go</p>`, `<input value="${party}">`, `<i class="Icon-check"></i>`, `<span style="font-family: FontAwesome">x</span>`, `<span style="font-family: Feather-Icons">x</span>`]) caught("no-emoji-icons", b);
    for (const b of [`<button value="${party}">Go</button>`, `<p data-x="${party}">Go</p>`, `<i>Go</i>`, `<b class="icon">Go</b>`, `<p title="\u00a9">Go</p>`, `<svg></svg>`]) clean("no-emoji-icons", b);
    for (const tag of ["button", "a"]) {
      const r = run(`<${tag}><svg></svg></${tag}>`)["no-emoji-icons"];
      expect(r).toMatchObject({ pass: true, count: 0 });
      expect(r.items).toHaveLength(1);
      expect(r.items[0].detail).toMatch(new RegExp(`^warning: inline svg inside ${tag}`));
    }
  });

  it("fits-window judges phone widths only, whichever element hides the overflow, and names the element that starts it", () => {
    const wide = `<section data-box="0 0 420 40"><p data-box="0 0 420 20">Wide</p></section>`;
    for (const [w, bad] of [[320, true], [375, true], [600, true], [601, false], [1280, false]] as const) { view(w, w + 60); expect(run(wide)["fits-window"].pass, String(w)).toBe(!bad); }
    view(375);
    for (const el of ["html", "body"]) for (const how of ["hidden", "clip"]) {
      const r = run(wide, { css: `${el} { overflow-x: ${how}; }` })["fits-window"];
      expect([r.pass, r.count], `${el} ${how}`).toEqual([false, 1]);
      expect(r.items.map((i) => i.selector)).toEqual(["html", "body > section"]);
    }
    clean("fits-window", wide);
    for (const how of ["auto", "scroll", "hidden", "clip"]) clean("fits-window", `<div style="overflow-x: ${how}" data-box="0 0 375 20">${wide}</div>`, { css: "body { overflow-x: hidden; }" });
    for (const [right, bad] of [[375, false], [375.5, false], [376, true]] as const) expect(run(`<p data-box="0 0 ${right} 20">Wide</p>`, { css: "body { overflow-x: hidden; }" })["fits-window"].pass, String(right)).toBe(!bad);
    clean("fits-window", `<p data-box="420 0 0 20"></p>`, { css: "body { overflow-x: hidden; }" });
  });

  it("fits-window: a popup is anything that opened and floats, by position, role or element, to half a pixel", () => {
    view(375);
    Object.defineProperty(window, "innerHeight", { value: 800, configurable: true });
    const open = (html: string) => { run(`<main></main>`); core.popups.snapshot(document); document.querySelector("main")!.innerHTML = html; return core.popups.offscreen(document).length; };
    const OUT = `data-box="-20 100 100 100"`, HIGH = `data-box="100 -20 100 100"`;
    for (const el of [`<div style="position: fixed" ${OUT}>`, `<div style="position: absolute" ${OUT}>`, `<div role="menu" ${OUT}>`, `<div role="listbox" ${OUT}>`, `<div popover ${OUT}>`, `<dialog open ${OUT}>`]) expect(open(`${el}a`), el).toBe(1);
    for (const el of [`<div ${OUT}>`, `<div style="position: relative" ${OUT}>`, `<dialog style="position: static" ${OUT}>`, `<div style="position: fixed" data-box="0 0 0 50">`, `<div style="position: fixed" data-box="0 0 50 0">`]) expect(open(`${el}a`), el).toBe(0);
    // Above or below the window is lost for a layer that does not scroll with the page.
    for (const [el, bad] of [[`<div style="position: fixed" ${HIGH}>`, 1], [`<div popover ${HIGH}>`, 1], [`<dialog open ${HIGH}>`, 1], [`<div style="position: absolute" ${HIGH}>`, 0]] as const) expect(open(`${el}a`), el).toBe(bad);
    for (const [b, bad] of [["7.5 7.5 360 785", 0], ["7 100 100 100", 1], ["267.5 100 100 100", 0], ["268 100 100 100", 1], ["100 7 100 100", 1], ["100 693 100 100", 1]] as const) expect(open(`<div style="position: fixed" data-box="${b}">a</div>`), b).toBe(bad);
    // A scrim covers the whole window and is fixed; anything short of that is a popup off the edge.
    for (const b of ["0 0 375 700", "0 100 375 700", "0 0 300 800", "75 0 300 800"]) expect(open(`<div style="position: fixed" data-box="${b}">a</div>`), b).toBe(1);
    expect(open(`<div style="position: absolute" data-box="0 0 375 800">a</div>`)).toBe(1);
    // What was there before the click is not judged; what came with it is counted.
    run(`<div id="old" style="position: fixed" ${OUT}>a</div>`);
    core.popups.snapshot(document);
    expect([core.popups.offscreen(document).length, core.popups.shownSince(document)]).toEqual([0, 0]);
    document.body.insertAdjacentHTML("beforeend", `<p>b</p><p data-box="0 0 0 9">c</p>`);
    expect(core.popups.shownSince(document)).toBe(1);
  });

  it("[focus-ring-contrast-page] the ring is looked for on the control, its label and its row, and measured on every side that is in the window", () => {
    view(400);
    Object.defineProperty(window, "innerHeight", { value: 400, configurable: true });
    const css = ":root { --page: #ffffff; }", RING = "outline: 2px solid #1d1d1f; outline-offset: 2px", BOX = `data-box="100 100 100 40"`;
    document.elementFromPoint = () => document.body;
    const on = (html: string) => { run(html, { css }); return core.focus(document, document.querySelector("input, button")!); };
    for (const html of [
      `<input style="${RING}" ${BOX}>`, `<label for="a" style="${RING}" ${BOX}>A</label><p><input id="a"></p>`, `<input><label style="${RING}" ${BOX}>A</label>`, `<label style="${RING}" ${BOX}><input></label>`,
      ...["os-check", "os-choice", "os-seg"].map((c) => `<div class="${c}" style="${RING}" ${BOX}><input></div>`),
    ]) expect(on(html), html).toMatchObject({ ring: true, ok: true });
    for (const html of [`<input ${BOX}>`, `<div style="${RING}" ${BOX}><input></div>`, `<input><p style="${RING}" ${BOX}>A</p>`, `<input style="${RING}; opacity: 0" ${BOX}>`, `<input style="${RING}" data-box="0 0 1 40">`, `<input style="${RING}" data-box="0 0 40 1">`, `<input style="outline: 0px solid #1d1d1f" ${BOX}>`, `<input style="outline: 2px none #1d1d1f" ${BOX}>`]) expect(on(html), html).toMatchObject({ ring: false });
    // A dark surface on any one side loses a dark ring; past the window's edge there is nothing to lose it on.
    const near = (html: string, dark: (x: number, y: number) => boolean) => { document.elementFromPoint = (x, y) => (dark(x, y) ? document.querySelector("aside") : document.body); return on(`${html}<aside style="background-color: #000000"></aside>`); };
    const all = `<button style="${RING}" ${BOX}>Save</button>`;
    for (const [side, dark] of Object.entries({ top: (x: number, y: number) => y < 100 && x === 150, right: (x: number, y: number) => x > 200 && y === 120, bottom: (x: number, y: number) => y > 140 && x === 150, left: (x: number, y: number) => x < 100 && y === 120 })) expect(near(all, dark), side).toMatchObject({ ring: true, ok: false });
    expect(near(all, () => false)).toMatchObject({ ok: true });
    // Two pixels away, plus half the ring: the point sampled is the ring's own middle.
    expect(near(all, (_x, y) => y === 97)).toMatchObject({ ok: false });
    for (const at of ["0 100 100 40", "100 0 100 40", "300 100 100 40", "100 360 100 40"]) {
      const seen: number[][] = [];
      expect(near(all.replace("100 100 100 40", at), (x, y) => { seen.push([x, y]); return false; }), at).toMatchObject({ ok: true });
      expect(seen, at).toHaveLength(3);
    }
    // Drawn inside the control, it stands on the control; on an image, nobody can say.
    expect(on(`<button style="outline: 2px solid #1d1d1f; outline-offset: -4px; background-color: #000000" ${BOX}>Save</button>`)).toMatchObject({ ring: true, ok: false });
    document.elementFromPoint = () => document.querySelector("button");
    expect(on(`<div style="background-color: #000000"><button style="${RING}; background-color: #ffffff" ${BOX}>Save</button></div>`)).toMatchObject({ ring: true, ok: false });
    expect(on(`<div style="background-image: linear-gradient(red, blue)"><button style="${RING}" ${BOX}>Save</button></div>`)).toMatchObject({ ring: true, unknown: true });
    for (const e of [document.body, document.documentElement]) expect(core.focus(document, e)).toBe(null);
    run(all);
    document.querySelector("button")!.focus();
    expect(core.focus(document)).toMatchObject({ ring: true });
  });

  it("the runner is handed a submit button that is in no form, and a count past the list's end is still the count", () => {
    run(`<button type="submit">Go</button><form><button type="button">Menu</button><button>Send</button></form>`);
    expect(core.popups.visibleTriggers(document).map((e) => e.textContent)).toEqual(["Go", "Menu"]);
    const r = run(`<p style="color: #123456">Text</p>`.repeat(45))["token-colors"];
    expect([r.pass, r.count, r.items.length]).toEqual([false, 45, 40]);
    expect(run(`<main id="m"><p class="a b c" style="color: #123456">Text</p></main>`)["token-colors"].items[0].selector).toBe("main#m > p.a.b");
  });

  it("an exemption covers its host and what is in it, for each of the three rules, and its limits are exact", () => {
    const why = (w = "user supplied swatch color shown as is") => `data-orrery-why="${w}"`;
    const at = (rule: string, attrs = why(), inner = `<p style="color: #eeeeee">Text</p>`) => `<div data-orrery-exempt="${rule}" ${attrs}>${inner}</div>`;
    for (const rule of ["token-colors", "literal-values", "contrast"]) {
      clean(rule, at(rule));
      clean(rule, at("token-colors literal-values contrast"));
      caught(rule, at(rule) + `<p style="color: #eeeeee">Beside it</p>`);
      const items = run(at(rule))[rule].items;
      expect(items).toEqual([{ selector: "body > div", detail: "warning: exempted (user supplied swatch color shown as is)" }]);
    }
    for (const rule of core.RULES.filter((r) => !["token-colors", "literal-values", "contrast"].includes(r))) expect(fails(rule, at(rule)).join(), rule).toContain(`${rule} is not exemptable`);
    // Fifteen letters and three words is the least a reason may be.
    clean("contrast", at("contrast", why("swatch shown asis")));
    for (const w of ["swatch shown asi", "swatch shownasis", "swatch         a b"]) caught("contrast", at("contrast", why(w)));
    // The size is that of everything in it, so a host with no box of its own cannot hide what it holds.
    Object.defineProperty(window, "innerHeight", { value: 800, configurable: true });
    const holds = (...boxes: string[]) => at("contrast", `${why()} data-box="0 0 0 0"`, boxes.map((b) => `<p style="color: #eeeeee" data-box="${b}">Text</p>`).join(""));
    clean("contrast", holds("0 0 1280 400"));
    caught("contrast", holds("0 0 1280 401"));
    caught("contrast", holds("0 0 100 20", "1180 780 100 20"));
    clean("contrast", holds("0 0 100 20", "0 780 0 20", "1180 0 100 0"));
    for (const cls of ["os-doc", "os-front", "os-evidence"]) caught("contrast", at("contrast", `${why()} class="${cls}"`));
    for (const el of [document.body, document.documentElement]) {
      el.setAttribute("data-orrery-exempt", "contrast");
      el.setAttribute("data-orrery-why", "user supplied swatch color shown as is");
      try { caught("contrast", `<p style="color: #eeeeee" data-box="0 0 9 9">Text</p>`); } finally { el.removeAttribute("data-orrery-exempt"); }
    }
  });
});
