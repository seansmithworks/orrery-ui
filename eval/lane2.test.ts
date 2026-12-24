// @vitest-environment jsdom
// The lane 2 scorers with no browser and no model: what counts as a hard-coded color, and what one bad brand, one control that cannot be
// reached or one small hit area does to a cell's score. Page code runs in jsdom with boxes from a data-box attribute, since jsdom lays
// nothing out; `npm run eval:selftest` runs the same scorers in Chromium.
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import "../artifact/check/screen.js";

const axe = vi.hoisted(() => ({ tags: [] as string[][], violations: (_brand: string, _steps: number): object[] => [] }));
vi.mock("@axe-core/playwright", () => ({
  default: class {
    page: { brand: string; steps: number };
    constructor({ page }: { page: { brand: string; steps: number } }) { this.page = page; }
    withTags(tags: string[]) { axe.tags.push(tags); return this; }
    async analyze() { return { violations: axe.violations(this.page.brand, this.page.steps) }; }
  },
}));

// @ts-expect-error plain .mjs module with no types
import { browse } from "./lane2/browse.mjs";
// @ts-expect-error plain .mjs module with no types
import { brandLiterals, workCell } from "./lane2/cell.mjs";
// @ts-expect-error plain .mjs module with no types
import { BRANDS, BRAND_ATTRS, CONDITIONS, CONDITIONS_DIR, HEADLINE, REPO, WORK } from "./lane2/common.mjs";
// @ts-expect-error plain .mjs module with no types
import { scoreLane2Cell } from "./lane2/score.mjs";

// Some of these start a process; a busy runner must not turn that into a failure.
vi.setConfig({ testTimeout: 120000 });
const SCREEN = (globalThis as unknown as { orreryScreen: { CHECKS: string[]; ARTIFACT: string[] } }).orreryScreen;
const tmp = mkdtempSync(join(tmpdir(), "lane2-unit-"));
const ids: string[] = [];
afterAll(() => { rmSync(tmp, { recursive: true, force: true }); for (const id of ids) rmSync(join(WORK, id), { recursive: true, force: true }); });
let n = 0;
const id = () => { ids.push(`unit-${process.pid}-${++n}`); return ids.at(-1)!; };
function sources(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmp, "src-"));
  for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); }
  return dir;
}
const colors = (files: Record<string, string>, condition = "bare"): string[] => brandLiterals(workCell(id(), sources(files), condition), condition);

describe("eval lane 2: hard-coded colors", () => {
  it("finds every way to write a color, once each, in CSS and in TSX", () => {
    for (const c of ["#fff", "#333", "#fffa", "#1d1d1f", "#1d1d1f80", "#FFF", "rgb(0 0 0)", "rgba(0, 0, 0, 0.5)", "hsl(0 0% 0%)", "hsla(0, 0%, 0%, 1)", "hwb(0 0% 0%)", "lab(50% 0 0)", "lch(50% 0 0)", "oklab(0.5 0 0)", "oklch(0.5 0 0)", "white", "black", "tomato", "whitesmoke"]) {
      const css = colors({ "a.css": `.a {\n  background: ${c};\n}\n` });
      expect(css, c).toHaveLength(1);
      expect(css[0], c).toMatch(/^a\.css:2 /);
      expect(colors({ "solution.tsx": `export default () => <p style={{ color: "${c}" }}>a</p>;\n` }), c).toHaveLength(1);
    }
    expect(colors({ "a.css": ".a { border: 1px solid #ccc; box-shadow: 0 0 2px #000, 0 0 4px #111; }" })).toHaveLength(3);
    for (const c of ["bg-slate-100", "text-red-600", "border-zinc-50", "bg-white", "text-black"]) expect(colors({ "solution.tsx": `export default () => <p className="p-4 ${c}">a</p>;\n` }), c).toHaveLength(1);
  });

  it("knows the sixteen basic CSS colors and every hue of Tailwind's palette, on any utility", () => {
    const basic = "aqua black blue fuchsia gray green lime maroon navy olive purple red silver teal white yellow".split(" ");
    const hues = "slate gray zinc neutral stone red orange amber yellow lime green emerald teal cyan sky blue indigo violet purple fuchsia pink rose".split(" ");
    const css = colors({ "a.css": basic.map((c) => `.a { color: ${c}; }`).join("\n") });
    expect(css.map((l) => l.split(" ").at(-1))).toEqual(basic);
    const tsx = colors({ "solution.tsx": hues.map((h, i) => `export const c${i} = "${["bg", "text", "border", "ring", "from"][i % 5]}-${h}-${i % 2 ? 50 : 950}";`).join("\n") });
    expect(tsx.map((l) => Number(/:(\d+) Tailwind/.exec(l)?.[1]))).toEqual(hues.map((_, i) => i + 1));
  });

  it("passes brand variables, comments and words that only look like a color", () => {
    expect(colors({
      "a.css": "/* #fff */\n.white-space { white-space: nowrap; color: var(--text); background: color-mix(in srgb, var(--accent) 8%, transparent); }\n",
      "solution.tsx": '// red, #fff\nimport "./a.css";\nexport default () => <a href="#details" className="bg-layer-1 text-muted">The red team</a>;\n',
    })).toEqual([]);
  });

  it("reads every file the agent wrote, and only the lines it added to a kit file", () => {
    expect(colors({ "solution.tsx": "export default () => null;\n", "parts/Card.tsx": 'export const c = "#fff";\n', "parts/card.css": ".a { color: #333; }\n", "parts/theme.ts": 'export const ink = "tomato";\nexport const page = { fill: "rgb(1 2 3)", className: "bg-zinc-50" };\n' }).map((l) => l.split(" ")[0]).sort()).toEqual(["parts/Card.tsx:1", "parts/card.css:1", "parts/theme.ts:1", "parts/theme.ts:2", "parts/theme.ts:2"]);
    const kit = readFileSync(join(REPO, "kit/kit.css"), "utf8");
    expect(colors({ "kit/kit.css": kit }, "orrery")).toEqual([]);
    expect(colors({ "kit/kit.css": `${kit}\n.mine { color: #123; }\n` }, "orrery")).toHaveLength(1);
  });
});

// ---- A stand-in page. Its DOM is this file's jsdom document; brand, focus, steps and pixels come from the script.
type Script = { html?: string; load?: (brand: string) => string | undefined; error?: (brand: string) => string | undefined; missing?: string[]; tabs?: string[]; ring?: (el: Element | null) => boolean; ratios?: [number, number]; overlay?: "stuck" | "lost"; changed?: number; screen?: (at: { phone: boolean; steps: number }) => string[] };
const box = (e: Element) => (e.getAttribute("data-box") ?? "0 0 100 44").split(" ").map(Number);
Element.prototype.getBoundingClientRect = function () {
  const [x, y, w, h] = box(this);
  return { x, y, left: x, top: y, width: w, height: h, right: x + w, bottom: y + h, toJSON() {} } as DOMRect;
};
Element.prototype.scrollIntoView = () => {};
Object.defineProperty(HTMLElement.prototype, "isContentEditable", { get(this: HTMLElement) { return this.getAttribute("contenteditable") === "true"; } });
// What a press lands on: the last element whose box, or whose larger data-hit box, holds the point.
// data-round clips it to the ellipse in that box, as a full border-radius does.
document.elementFromPoint = (x, y) => [...document.querySelectorAll("[data-box]")].filter((e) => {
  const [l, t, w, h] = (e.getAttribute("data-hit") ?? e.getAttribute("data-box"))!.split(" ").map(Number);
  if (e.hasAttribute("data-round")) return ((x - l - w / 2) / (w / 2)) ** 2 + ((y - t - h / 2) / (h / 2)) ** 2 <= 1;
  return x >= l && x <= l + w && y >= t && y <= t + h;
}).pop() ?? document.body;

const HTML = '<div id="root"><button data-box="0 0 100 44">Open</button><a href="#x" data-box="0 100 60 20" data-hit="0 88 60 44">Link</a></div>';
function runner(script: Script = {}) {
  const opened: string[] = [];
  const newPage = async () => {
    const on: Record<string, (e: Error) => void> = {};
    let tab = 0, open = false;
    const target = (name: string) => [...document.querySelectorAll<HTMLElement>("button, a, input")].find((e) => e.textContent === name) ?? null;
    const locator = (name: string, role = "text") => ({
      first() { return this; },
      isVisible: async () => (name === "Popup text" ? open : !script.missing?.some((m) => m === name || m === `${role} ${name}`)),
      click: async () => { p.steps++; },
      focus: async () => target(name)?.focus(),
      evaluate: async (fn: (el: Element | null) => boolean) => fn(target(name)),
    });
    const p = {
      brand: "", steps: 0,
      on: (name: string, fn: (e: Error) => void) => { on[name] = fn; },
      goto: async (url: string) => {
        p.brand = new URL(url).searchParams.get("brand")!;
        opened.push(p.brand);
        document.body.innerHTML = script.html ?? HTML;
        delete document.body.dataset.loadError;
        const failed = script.load?.(p.brand), thrown = script.error?.(p.brand);
        if (failed) document.body.dataset.loadError = failed;
        if (thrown) on.pageerror?.(new Error(thrown));
      },
      waitForFunction: async () => {},
      waitForTimeout: async () => {},
      evaluate: async (fn: string | ((arg: unknown) => unknown), arg: unknown) => {
        if (typeof fn !== "string") return fn(arg);
        // The finished-screen checks (screen.js, tested in screen.test.ts) say what the script tells them to.
        const checks = (_: unknown, { phone }: { phone: boolean }) => (script.screen?.({ phone, steps: p.steps }) ?? []).map((check) => ({ check, selector: "p", detail: "seeded" }));
        Object.assign(globalThis, { orreryScreen: Object.assign(checks, { CHECKS: SCREEN.CHECKS, ARTIFACT: SCREEN.ARTIFACT }) });
      },
      screenshot: async () => Buffer.from(`${p.brand}|${document.activeElement === document.body ? "" : document.activeElement?.textContent}`),
      keyboard: {
        press: async (key: string) => {
          if (key === "Tab") { const stops = script.tabs ?? ["Open", "Link"]; target(stops[tab++ % stops.length])?.focus(); }
          if (key === "Enter") open = true;
          if (key === "Escape" && script.overlay !== "stuck") { open = false; if (script.overlay === "lost") (document.activeElement as HTMLElement).blur(); }
        },
      },
      getByRole: (role: string, { name }: { name: string }) => locator(name, role),
      getByText: (name: string) => locator(name),
    };
    return p;
  };
  const [lightDark, darkSolar] = script.ratios ?? [1, 1];
  return {
    opened,
    rs: {
      servers: Object.fromEntries(CONDITIONS.map((c: string) => [c, { url: "http://127.0.0.1:1" }])),
      browser: { newContext: async () => ({ newPage, close: async () => {} }) },
      downscale: async (b: Buffer) => b,
      // Between brands the script says how much changed; within one, whether focus drew anything.
      diff: async (a: Buffer, b: Buffer) => {
        const [x, y] = [a, b].map((v) => v.toString().split("|")[0]);
        if (x !== y) return { ratio: x === "orrery-light" ? lightDark : darkSolar, changed: 1 };
        return { ratio: 0, changed: script.ring?.(document.activeElement) === false ? 0 : script.changed ?? 10000 };
      },
    },
  };
}
const SOLUTION = { "solution.tsx": "export default () => <p>Hello</p>;\n" };
const look = async (script: Script = {}, scenario: object = {}) => {
  const r = runner(script);
  return { ...(await browse(r.rs, workCell(id(), sources(SOLUTION), "bare"), "bare", scenario, join(tmp, "shots"), join(tmp, "full"))), opened: r.opened };
};
const step = { role: "button", name: "Open" };
const violation = (rule: string, impact = "serious") => ({ id: rule, impact, nodes: [{ target: ["p"] }] });

describe("eval lane 2: browser scorers", () => {
  beforeEach(() => { axe.tags.length = 0; axe.violations = () => []; });

  it("a page is seen in every mode of brand orrery, and in another brand, each with a brand and a mode to set", () => {
    const modes = readdirSync(join(REPO, "tokens/brands/orrery/modes")).map((f) => `orrery-${f.split(".")[0]}`);
    expect(BRANDS).toEqual(expect.arrayContaining(modes));
    expect(BRANDS.filter((b: string) => !modes.includes(b))).not.toEqual([]);
    for (const b of BRANDS) expect(BRAND_ATTRS[b], b).toEqual([b.split("-")[0], b.split("-")[1] ?? expect.any(String)]);
  });

  it("every folder of condition files is a condition a run is scored in", () => {
    const folders = readdirSync(CONDITIONS_DIR, { withFileTypes: true }).filter((e) => e.isDirectory() && e.name !== "shared").map((e) => e.name);
    expect(folders).not.toEqual([]);
    expect(CONDITIONS).toEqual(expect.arrayContaining(folders));
  });

  it("a good page passes them all, seen in every brand at both widths and by axe before and after the steps", async () => {
    const r = await look({}, { steps: [step] });
    for (const s of ["axe", "keyboard", "hit-target", "screen", "brandVisual"]) expect(r[s], s).toMatchObject({ score: 1, pass: true, details: [] });
    for (const b of BRANDS) expect(r.opened.filter((x) => x === b).length, b).toBeGreaterThanOrEqual(2);
    expect(axe.tags).toHaveLength(6);
    for (const t of axe.tags) expect([...t].sort()).toEqual(["wcag21a", "wcag21aa", "wcag22aa", "wcag2a", "wcag2aa"]);
  });

  it("axe: a serious or critical violation in any one brand, before or after the steps, costs that brand", async () => {
    for (const bad of BRANDS) for (const after of [0, 1]) for (const impact of ["serious", "critical"]) {
      axe.violations = (brand, steps) => (brand === bad && steps === after ? [violation("color-contrast", impact)] : []);
      const r = (await look({}, { steps: [step] })).axe;
      expect(r.score).toBeCloseTo(2 / 3);
      expect([r.pass, r.details.length, r.details[0].startsWith(`${bad}: `)]).toEqual([false, 1, true]);
    }
    axe.violations = () => [violation("region", "moderate")];
    expect((await look()).axe.pass).toBe(true);
    axe.violations = () => [];
    expect((await look({ error: (b) => (b === "solar" ? "x is undefined" : undefined) })).axe).toMatchObject({ pass: false });
  });

  it("screen: each check with a finding, at either width, before or after the steps, costs its share once", async () => {
    // The checks that only an Artifact page can fail are no free passes here.
    expect(SCREEN.ARTIFACT.filter((c) => SCREEN.CHECKS.includes(c))).toEqual(["number-center", "box-in-box"]);
    const all = SCREEN.CHECKS.length - 2;
    for (const phone of [false, true]) for (const steps of [0, 1]) {
      const r = (await look({ screen: (at) => (at.phone === phone && at.steps === steps ? ["dead-link"] : []) }, { steps: [step] })).screen;
      expect(r).toMatchObject({ score: (all - 1) / all, pass: false, details: [`${phone ? 375 : 1280}px ${steps ? "after steps" : "page"}: dead-link: p seeded`] });
    }
    expect((await look({ screen: () => ["dead-link", "dead-link", "status-dot"] }, { steps: [step] })).screen).toMatchObject({ score: (all - 2) / all, pass: false });
    // What an opened overlay moves is its library's own; what moves on the page itself is not.
    expect((await look({ screen: ({ steps }) => (steps ? ["reduced-motion"] : []) }, { steps: [step] })).screen.pass).toBe(true);
    expect((await look({ screen: () => ["reduced-motion"] })).screen.pass).toBe(false);
  });

  it("a page that does not load in one brand scores zero everywhere", async () => {
    for (const bad of BRANDS) {
      const r = await look({ load: (b) => (b === bad ? "SyntaxError: bad" : undefined) });
      for (const s of ["axe", "keyboard", "hit-target", "screen", "brandVisual"]) expect(r[s], `${bad} ${s}`).toMatchObject({ score: 0, pass: false });
    }
  });

  it("keyboard: a control Tab never reaches, and one that shows no focus, each fail", async () => {
    const unreached = (await look({ tabs: ["Open"] })).keyboard;
    expect(unreached).toMatchObject({ score: 0.75, pass: false, details: ["not reachable by Tab: Link"] });
    const invisible = (await look({ ring: (el) => el?.textContent !== "Link" })).keyboard;
    expect(invisible).toMatchObject({ score: 0.75, pass: false, details: ["no visible focus indicator: Link"] });
    // A div that only says it is a button is a control too, and Tab never stops on it.
    const fake = (await look({ html: HTML.replace("</div>", '<div role="button" data-box="0 200 100 44">Fake</div></div>') })).keyboard;
    expect(fake).toMatchObject({ pass: false, details: ["not reachable by Tab: Fake"] });
    expect((await look({ tabs: [] })).keyboard).toMatchObject({ score: 0, pass: false });
  });

  it("keyboard: an overlay opens on Enter, closes on Escape and gives focus back", async () => {
    const scenario = { overlay: { trigger: step, text: "Popup text" } };
    expect((await look({}, scenario)).keyboard).toMatchObject({ score: 1, pass: true });
    expect((await look({ overlay: "stuck" }, scenario)).keyboard).toMatchObject({ pass: false, details: ["overlay: Escape did not close it"] });
    expect((await look({ overlay: "lost" }, scenario)).keyboard).toMatchObject({ pass: false, details: ['overlay: focus did not return to "Open"'] });
    expect((await look({ missing: ["Open"] }, scenario)).keyboard.pass).toBe(false);
  });

  it("hit-target: a control passes on its 44px reach, not its drawn size, and a small one fails at both widths", async () => {
    const small = (hit: string) => HTML.replace('data-hit="0 88 60 44"', hit);
    const r = (await look({ html: small("") }))["hit-target"];
    expect(r).toMatchObject({ score: 0.5, pass: false, total: 4 });
    expect(r.details).toEqual(['1280px page: "Link" is 60x20, its hit area is under 44x44', '375px page: "Link" is 60x20, its hit area is under 44x44']);
    const dialog = HTML.replace("</div>", '<div role="dialog"><button data-box="0 200 30 20">Close</button></div></div>');
    expect((await look({ html: dialog }, { steps: [step] }))["hit-target"].details).toContain('375px overlay: "Close" is 30x20, its hit area is under 44x44');
    expect((await look({ html: small('data-hit="0 90 60 40"') }))["hit-target"].pass).toBe(false);
  });

  it("hit-target: the whole 44px square is looked at, so a neighbour over any edge, corner or the middle of it fails, and a 44px circle passes", async () => {
    // One 44px control at 0 0, with something else laid over one part of it.
    const covered = (cover: string) => `<div id="root"><button data-box="0 0 44 44">Open</button>${cover && `<i data-box="${cover}"></i>`}</div>`;
    const passes = async (html: string) => (await look({ html, tabs: ["Open"] }))["hit-target"].pass;
    expect(await passes(covered(""))).toBe(true);
    for (const [part, cover] of Object.entries({
      "left edge": "0 0 3 44", "right edge": "41 0 3 44", "top edge": "0 0 44 3", "bottom edge": "0 41 44 3", middle: "18 18 8 8",
      "top left": "0 0 12 12", "top right": "32 0 12 12", "bottom left": "0 32 12 12", "bottom right": "32 32 12 12",
    })) expect(await passes(covered(cover)), part).toBe(false);
    expect(await passes(covered("44 0 44 44"))).toBe(true);
    expect(await passes(covered("").replace("<button", "<button data-round"))).toBe(true);
    // Too narrow, or too short, by a few pixels.
    for (const b of ["0 0 38 44", "0 0 44 38"]) expect(await passes(covered("").replace("0 0 44 44", b)), b).toBe(false);
  });

  it("a control is anything a person can operate: every tag and role that says so, and not one that is off, hidden or only a container", async () => {
    const ctl = (html: string) => `<div id="root"><button data-box="0 0 100 44">Open</button>${html}</div>`;
    const at = `data-box="0 100 30 20"`;
    // Too small to press, so each one that is looked at is a finding by name.
    const small = async (html: string) => (await look({ html: ctl(html), tabs: ["Open"] }))["hit-target"].details.filter((d: string) => d.startsWith("1280px")).length;
    for (const tag of [`<a href="#x" ${at}>X</a>`, `<button ${at}>X</button>`, `<input ${at}>`, `<select ${at}></select>`, `<textarea ${at}></textarea>`, `<details><summary ${at}>X</summary></details>`]) expect(await small(tag), tag).toBe(1);
    for (const role of ["button", "link", "tab", "switch", "checkbox", "radio", "menuitem", "menuitemcheckbox", "menuitemradio", "option", "combobox", "slider", "spinbutton"]) expect(await small(`<div role="${role}" ${at}>X</div>`), role).toBe(1);
    expect(await small(`<div contenteditable="true" ${at}>X</div>`)).toBe(1);
    for (const role of ["treeitem", "gridcell", "textbox", "searchbox"]) expect(await small(`<div role="${role}" tabindex="0" ${at}>X</div>`), role).toBe(1);
    for (const off of [
      `<a ${at}>X</a>`, `<input type="hidden" ${at}>`, `<button disabled ${at}>X</button>`, `<button aria-disabled="true" ${at}>X</button>`, `<div inert><button ${at}>X</button></div>`, `<div aria-hidden="true"><button ${at}>X</button></div>`,
      `<button style="visibility: hidden" ${at}>X</button>`, `<button style="display: none" ${at}>X</button>`, `<button style="opacity: 0" ${at}>X</button>`, `<button data-box="0 100 0 0">X</button>`,
      `<div role="tablist" tabindex="0" ${at}>X</div>`, `<div role="radiogroup" tabindex="0" ${at}>X</div>`, `<div ${at}>X</div>`,
    ]) expect(await small(off), off).toBe(0);
    // A visually hidden input is pressed through its label.
    expect(await small(`<label data-box="0 100 30 20"><input type="checkbox" data-box="0 100 1 1">X</label>`)).toBe(0);
    // The label that names a control, or wraps it, is part of what can be pressed.
    const label = (html: string) => look({ html: ctl(html), tabs: ["Open"] }).then((r) => r["hit-target"].pass);
    expect(await label(`<input type="checkbox" id="c" data-box="15 100 30 20"><label for="c" data-box="0 88 60 44">X</label>`)).toBe(true);
    expect(await label(`<label data-box="0 88 60 44"><input type="checkbox" data-box="15 100 30 20">X</label>`)).toBe(true);
    expect(await label(`<input type="checkbox" id="c" data-box="15 100 30 20"><label for="other" data-box="0 88 60 44">X</label>`)).toBe(false);
  });

  it("keyboard: Tab must reach what is a stop, one per radio group, and not an item its own group moves to", async () => {
    const keys = async (html: string, tabs: string[], script: Script = {}) => (await look({ html: `<div id="root"><button data-box="0 0 100 44">Open</button>${html}</div>`, tabs, ...script })).keyboard;
    const at = `data-box="0 100 100 44"`;
    for (const role of ["tab", "radio", "menuitem", "menuitemcheckbox", "menuitemradio", "option"]) {
      expect(await keys(`<button role="${role}" tabindex="-1" ${at}>Two</button>`, ["Open"]), role).toMatchObject({ score: 1, pass: true });
      expect(await keys(`<button role="${role}" ${at}>Two</button>`, ["Open"]), role).toMatchObject({ pass: false, details: ["not reachable by Tab: Two"] });
    }
    // Taken out of the Tab order by hand: not a stop, so not a miss either.
    expect(await keys(`<button tabindex="-1" ${at}>Two</button>`, ["Open"])).toMatchObject({ pass: true });
    const radio = (name: string, label: string) => `<label ${at}><input type="radio" name="${name}" aria-label="${label}" ${at}></label>`;
    const group = await keys(radio("a", "One") + radio("a", "Two") + radio("b", "Three"), ["Open"]);
    expect(group.details).toEqual(["not reachable by Tab: One", "not reachable by Tab: Three"]);
    expect(group.score).toBeCloseTo((1 / 3 + 1) / 2);
    expect(await keys("", [])).toMatchObject({ score: 0, pass: false });
    expect((await look({ html: '<div id="root"><p>Text</p></div>', tabs: [] })).keyboard).toMatchObject({ score: 1, pass: true });
    // A ring is seen when 1% of the area around the control changes, and never under 20 pixels: here 116 by 60.
    for (const [changed, pass] of [[70, true], [69, false], [1, false]] as const) expect((await keys("", ["Open"], { changed })).pass, String(changed)).toBe(pass);
    const tiny = (changed: number) => look({ html: '<div id="root"><button data-box="0 0 10 10">Open</button></div>', tabs: ["Open"], changed }).then((r) => r.keyboard.pass);
    expect([await tiny(20), await tiny(19)]).toEqual([true, false]);
  });

  it("a step finds its target by role, then as a button, then by its words, and says when the role was wrong", async () => {
    const steps = (role: string, missing: string[] = []) => look({ missing }, { steps: [{ role, name: "Open" }] }).then((r) => r.notes);
    expect(await steps("button")).toEqual([]);
    expect(await steps("tab", ["tab Open"])).toEqual(['"Open" has no role=tab; found as a button']);
    expect(await steps("tab", ["tab Open", "button Open"])).toEqual(['"Open" has no role=tab; found by its text']);
    expect(await steps("tab", ["Open"])).toEqual(['step "Open" (tab) not found']);
    const overlay = { overlay: { trigger: { role: "link", name: "Open" }, text: "Popup text" } };
    expect((await look({ missing: ["link Open"] }, overlay)).keyboard).toMatchObject({ score: 1, details: ['overlay: "Open" has no role=link; found as a button'] });
  });

  it("hit-target: what a step opens is looked at too, whichever kind of overlay it is, and only that", async () => {
    for (const el of ['div role="dialog"', 'div role="alertdialog"', 'div role="menu"', 'div role="listbox"', "dialog open"]) {
      const html = HTML.replace("</div>", `<${el}><button data-box="0 200 30 20">Close</button></${el.split(" ")[0]}></div>`);
      const d: string[] = (await look({ html }, { steps: [step] }))["hit-target"].details;
      expect(d.filter((x) => x.includes("overlay")), el).toEqual(['1280px overlay: "Close" is 30x20, its hit area is under 44x44', '375px overlay: "Close" is 30x20, its hit area is under 44x44']);
    }
  });

  it("brand: under half the page changing from light to dark, or under 30% from dark to solar, each cost half", async () => {
    expect((await look({ ratios: [0.5, 0.3] })).brandVisual).toMatchObject({ score: 1, pass: true });
    expect((await look({ ratios: [0.49, 0.3] })).brandVisual).toMatchObject({ score: 0.5, pass: false });
    expect((await look({ ratios: [0.5, 0.29] })).brandVisual).toMatchObject({ score: 0.5, pass: false });
    expect((await look({ ratios: [0, 0] })).brandVisual).toMatchObject({ score: 0, pass: false });
  });
});

describe("eval lane 2: a cell's score", () => {
  const score = (files: Record<string, string>, script: Script = {}, condition = "bare") => scoreLane2Cell(runner(script).rs, { id: id(), srcDir: sources(files), condition, scenario: {}, shotsDir: join(tmp, "s"), fullDir: join(tmp, "f") });
  beforeEach(() => { axe.violations = () => []; });

  it("the total is the mean of the five headline scorers, and brand is half color literals, half pixels", async () => {
    const good = await score(SOLUTION);
    expect(HEADLINE.map((h: string) => good[h].score)).toEqual([1, 1, 1, 1, 1]);
    expect(good.total).toBe(1);
    const literal = await score({ "solution.tsx": 'export default () => <p style={{ color: "#333" }}>Hello</p>;\n' });
    expect(literal.brand).toMatchObject({ score: 0.75, pass: false, literals: 1 });
    expect(literal.total).toBeCloseTo(4.75 / 5);
    // Pixels alone cost the other half; a type error in any file the agent wrote, not just the solution, costs the build.
    const pixels = await score({ ...SOLUTION, "util.ts": 'export const count: number = "three";\n' }, { ratios: [0, 0] });
    expect(pixels.brand).toMatchObject({ score: 0.5, pass: false, literals: 0 });
    expect(pixels.build).toMatchObject({ score: 0, pass: false });
    expect(pixels.build.details[0]).toMatch(/^util\.ts.*error TS2322/);
    expect(pixels.total).toBeCloseTo(3.5 / 5);
    // The finished-screen checks are shown beside the total, never in it.
    const screen = await score(SOLUTION, { screen: () => ["dead-link"] });
    expect([screen.screen.pass, screen.total]).toEqual([false, 1]);
  });

  it("a run that wrote no solution scores zero on every scorer", async () => {
    const r = await score({ "notes.md": "sorry" });
    expect(r.total).toBe(0);
    for (const h of [...HEADLINE, "screen"]) expect(r[h]).toMatchObject({ score: 0, pass: false });
  });
});
