// @vitest-environment jsdom
// The page checker's judgment (core.js) with no browser: jsdom computes the styles, and boxes come from a data-box attribute because
// jsdom lays nothing out. test.mjs runs the same rules in Chromium on whole pages; this pins each rule's edges, so a loosened number or a
// dropped case fails here. Titles open with the registry id of the rule they hold.
import { beforeEach, describe, expect, it } from "vitest";
import "./core.js";

type Item = { selector: string; detail: string };
type Rule = { rule: string; pass: boolean; count: number; items: Item[] };
type Core = {
  (doc: Document, opts?: object): Rule[];
  RULES: string[];
  focus(doc: Document, el?: Element): { ring: boolean; ok?: boolean; ratio?: number; unknown?: boolean } | null;
  popups: { snapshot(doc: Document): void; offscreen(doc: Document, gutter?: number): Item[]; visibleTriggers(doc: Document): Element[] };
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
    // Chrome computes backdrop-filter and jsdom does not, so the check is handed the value the way Chrome would.
    const computed = window.getComputedStyle;
    window.getComputedStyle = (el, pe) => new Proxy(computed.call(window, el, pe), { get: (s, k) => (k === "backdropFilter" ? (el.getAttribute("data-backdrop") ?? "none") : typeof s[k as never] === "function" ? (s[k as never] as () => void).bind(s) : s[k as never]) });
    try {
      caught("one-shadow", `<div data-backdrop="blur(4px) drop-shadow(rgb(0, 0, 0) 0px 1px 2px)">Panel</div>`);
      caught("one-shadow", lift.replace("<div", `<div data-backdrop="drop-shadow(rgb(0, 0, 0) 0px 1px 2px)"`));
      clean("one-shadow", `<div data-backdrop="blur(4px)">Panel</div>`);
    } finally { window.getComputedStyle = computed; }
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
});
