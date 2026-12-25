// The page checker's runner (check.mjs) with a stand-in for Playwright, so no browser runs: what a page that never loads, one bad window
// out of four, a weak focus ring or a popup off the screen does to the verdict and to the exit code.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
// @ts-expect-error plain .mjs module with no types
import { checkPages } from "./check.mjs";
import "./core.js";
import "./screen.js";

const { orreryCheck: CORE, orreryScreen: SCREEN } = globalThis as unknown as { orreryCheck: { RULES: string[] }; orreryScreen: { CHECKS: string[] } };

// Some of these start a process; a busy runner must not turn that into a failure.
vi.setConfig({ testTimeout: 120000 });
type Window = { theme: string; width: number };
type Script = {
  goto?: (w: Window) => void;
  rules?: (w: Window) => Record<string, string[]>;
  focus?: (w: Window) => object | null;
  popup?: (w: Window, gutter?: number) => { selector: string; detail: string }[];
  changed?: number;
  baseline?: (b: { tokens: Record<string, Record<string, string>>; brand: boolean; headBlocks: string[] }) => void;
};

/** A `playwright` whose pages answer from a script instead of rendering. The page code check.mjs passes in is run, on a page that holds
 * one control and an `orreryCheck` (core.js, tested in core.test.ts) that says what the script tells it to. */
function stub(script: Script, seen: string[] = []) {
  const newPage = (w: Window) => {
    const control = { seen: false, hasAttribute: () => control.seen, setAttribute: () => { control.seen = true; }, blur: () => { doc.activeElement = doc.body; } };
    const body = { textContent: 'A page' }, doc: { body: object; activeElement: object } = { body, activeElement: body };
    const orreryCheck = Object.assign((_: unknown, baseline: never) => {
      script.baseline?.(baseline);
      // The two rules the runner adds findings of its own to are always there, as they are in a real answer.
      return Object.entries({ contrast: [], "fits-window": [], ...script.rules?.(w) }).map(([rule, bad]: [string, string[]]) => (
        { rule, pass: !bad.length, count: bad.length, items: bad.map((detail) => ({ selector: "p", detail })) }));
    }, {
      focus: () => script.focus?.(w) ?? { end: true },
      popups: { visibleTriggers: () => (script.popup ? [control] : []), snapshot: () => {}, offscreen: (_: unknown, gutter?: number) => script.popup?.(w, gutter) ?? [], shownSince: () => script.changed ?? 0 },
    });
    return {
      goto: async () => { seen.push(`${w.theme}@${w.width}`); script.goto?.(w); },
      url: () => "file:///page.html",
      keyboard: { press: async () => { doc.activeElement = control; } },
      waitForTimeout: async () => {},
      locator: () => ({ click: async () => {} }),
      // Four windows are open at once, so each call puts its own page in place and is done with it before it returns.
      evaluate: async (code: string | ((arg?: unknown) => unknown), arg?: unknown) => {
        if (typeof code === "string") return undefined;
        Object.assign(globalThis, { document: doc, window: { scrollTo: () => {} }, orreryCheck, orreryScreen: () => [] });
        return code(arg);
      },
    };
  };
  return {
    chromium: {
      launch: async () => ({
        newContext: async ({ viewport, colorScheme }: { viewport: { width: number }; colorScheme: string }) => ({ newPage: async () => newPage({ theme: colorScheme, width: viewport.width }), close: async () => {} }),
        close: async () => {},
      }),
    },
  };
}
const check = async (script: Script, opts = {}) => (await checkPages(["page.html"], { pw: stub(script), ...opts }))[0];
const failing = (r: { rules: { rule: string; pass: boolean }[] }) => r.rules.filter((x) => !x.pass).map((x) => x.rule);

/** The rules a page is given a verdict on. */
const RULES: string[] = (await check({})).rules.map((r: { rule: string }) => r.rule);

const tmp = mkdtempSync(join(tmpdir(), "page-check-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

describe("page checker runner", () => {
  it("a page with nothing to report passes, after a look in both themes at both widths", async () => {
    const seen: string[] = [];
    const [r] = await checkPages(["page.html"], { pw: stub({}, seen) });
    expect(r).toMatchObject({ pass: true, loadError: null });
    expect(seen.sort()).toEqual(["dark@1280", "dark@375", "light@1280", "light@375"]);
  });

  it("a verdict is given on every rule the page code has, and on no other", () => {
    // screen.js looks for five more things that only a built screen is scored on: see check.mjs.
    const notHere = ["number-align", "tile-row", "nested-cards", "sideways-scroll", "squeezed-text"];
    expect([...RULES].sort()).toEqual([...CORE.RULES, ...SCREEN.CHECKS.filter((c) => !notHere.includes(c))].sort());
  });

  it("a page that never loads fails and says why, though no rule had a result to fail on", async () => {
    const r = await check({ goto: () => { throw new Error("net::ERR_CONNECTION_REFUSED\n  at page.goto"); } });
    expect(r).toMatchObject({ pass: false, loadError: "net::ERR_CONNECTION_REFUSED" });
  });

  it("a page that loads in three windows of four fails", async () => {
    const r = await check({ goto: ({ theme, width }) => { if (theme === "dark" && width === 375) throw new Error("boom"); } });
    expect(r).toMatchObject({ pass: false, loadError: "boom" });
  });

  it("one bad page among good ones fails only itself", async () => {
    let n = 0;
    const pw = stub({ rules: () => (n++ < 4 ? { contrast: ["ratio 2.10 < 4.5"] } : {}) });
    const r = await checkPages(["bad.html", "good.html"], { pw });
    expect(r.map((x: { pass: boolean }) => x.pass)).toEqual([false, true]);
  });

  it("any rule failing in any one window fails the page, and names the window", async () => {
    for (const rule of RULES) for (const [theme, width] of [["light", 375], ["dark", 1280]] as const) {
      const r = await check({ rules: (w): Record<string, string[]> => (w.theme === theme && w.width === width ? { [rule]: ["seeded"] } : {}) });
      expect(r.pass, rule).toBe(false);
      expect(failing(r)).toEqual([rule]);
      const hit = r.rules.find((x: { rule: string }) => x.rule === rule);
      expect(hit.fails).toEqual([`${theme}@${width}`]);
      expect(hit.items).toEqual([{ selector: "p", detail: "seeded", at: `${theme}@${width}` }]);
    }
  });

  it("a focus ring under 3:1 fails contrast; no ring at all only warns", async () => {
    const weak = await check({ focus: () => ({ selector: "a", ring: true, ok: false, detail: "focus ring 1.20:1" }) });
    expect([weak.pass, failing(weak)]).toEqual([false, ["contrast"]]);
    expect((await check({ focus: () => ({ selector: "a", ring: true, ok: true }) })).pass).toBe(true);
    const none = await check({ focus: () => ({ selector: "a", ring: false }) });
    expect(none.pass).toBe(true);
    expect(none.rules.find((x: { rule: string }) => x.rule === "contrast").items[0].detail).toBe("warning: no visible focus outline");
  });

  it("a popup that opens off the window fails fits-window", async () => {
    const r = await check({ popup: () => [{ selector: "div", detail: "opened popup outside viewport: right 400 > 367 (fixed)" }] });
    expect([r.pass, failing(r)]).toEqual([false, ["fits-window"]]);
    // It asks for the popups that come within 8px of the edge.
    const gutters: unknown[] = [];
    await check({ popup: (_, gutter) => { gutters.push(gutter); return []; } });
    expect(gutters).toEqual([8, 8, 8, 8]);
  });

  it("what a popup changed is undone by loading the page again, and what changed nothing is not", async () => {
    for (const [changed, loads] of [[0, 1], [3, 2]] as const) {
      const seen: string[] = [];
      await checkPages(["page.html"], { pw: stub({ popup: () => [], changed }, seen), themes: ["light"], widths: [375] });
      expect(seen).toEqual(Array(loads).fill("light@375"));
    }
  });

  it("a page is judged by the snapshot's token values, or the tokens or brand file it is given, never by its own", async () => {
    const root = join(import.meta.dirname, ".."), brandFile = join(root, "brands/example.tokens.json");
    const baseline = async (opts: object) => { let b: Parameters<NonNullable<Script["baseline"]>>[0] | undefined; await check({ baseline: (x) => { b = x; } }, opts); return b!; };
    const snapshot = JSON.parse(readFileSync(join(root, "snapshot/tokens.json"), "utf8"));
    const own = await baseline({}), branded = await baseline({ brandFile });
    for (const { name, value: v } of snapshot.color.tokens) if (typeof v === "object") expect(own.tokens[name], name).toEqual(v);
    expect([own.brand, branded.brand]).toEqual([false, true]);
    expect(branded.tokens.accent).not.toEqual(own.tokens.accent);
    expect(branded.headBlocks[0]).not.toBe(own.headBlocks[0]);
    for (const b of [own, branded]) expect(b.headBlocks[0]).toMatch(/^\s*[^<]*--page:/);
    snapshot.color.tokens.find((x: { name: string }) => x.name === "page").value = { light: "#fefefe", dark: "#010101" };
    const tokensFile = join(tmp, "tokens.json");
    writeFileSync(tokensFile, JSON.stringify(snapshot));
    for (const opts of [{ tokensFile }, { tokensFile, brandFile }]) {
      const b = await baseline(opts);
      expect(b.tokens.page).toEqual({ light: "#fefefe", dark: "#010101" });
      expect(b.headBlocks[0]).toContain("#fefefe");
    }
    writeFileSync(join(tmp, "bad.tokens.json"), "{}");
    await expect(check({}, { brandFile: join(tmp, "bad.tokens.json") })).rejects.toThrow();
  });

  it("a client's pale accent stays the button's fill, and the ring and the button's edge take a line color worked out from it", () => {
    const root = join(import.meta.dirname, ".."), brand = JSON.parse(readFileSync(join(root, "brands/example.tokens.json"), "utf8"));
    brand.color.accent = { $value: "#ffd400", $extensions: { "com.orrery": { dark: "#ffd400" } } };
    brand.color["on-accent"] = { $value: "#111111", $extensions: { "com.orrery": { dark: "#111111" } } };
    const file = join(tmp, "pale.tokens.json");
    writeFileSync(file, JSON.stringify(brand));
    const run = spawnSync("python3", ["-I", join(root, "head.py"), "--brand", file], { encoding: "utf8" });
    expect(run.stderr).toBe("");
    const light = run.stdout.slice(run.stdout.indexOf(":root {"), run.stdout.indexOf("@media"));
    const of = (name: string) => new RegExp(`--${name}: (#[0-9a-f]{6});`).exec(light)![1];
    const lum = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((n, c, i) => n + c * [0.2126, 0.7152, 0.0722][i], 0);
    expect(of("accent")).toBe("#ffd400");
    for (const ground of ["page", "layer-1", "layer-2"]) expect((lum(of(ground)) + 0.05) / (lum(of("accent-line")) + 0.05), ground).toBeGreaterThanOrEqual(3);
    // In dark the yellow reads as it is, and is its own line.
    expect(run.stdout.slice(run.stdout.indexOf("@media"))).toContain("--accent-line: var(--accent);");
    const bundle = run.stdout.slice(run.stdout.indexOf("/* bundle.css */"));
    expect(bundle).not.toContain("outline: var(--ring-width) solid var(--accent);");
    expect(bundle).toMatch(/\.os-button \{[^}]*border: var\(--line-width\) solid var\(--accent-line\);/);
  });

  it("the command exits 1 and prints FAIL for a page that does not load, and 0 for one that passes", () => {
    const cli = (goto: string, ...args: string[]) => {
      const pw = join(tmp, "playwright.cjs");
      const page = `{ goto: async (url) => { ${goto} }, url: () => 'x', keyboard: { press: async () => {} }, waitForTimeout: async () => {}, evaluate: async (code, arg) => (typeof code === 'function' ? code(arg) : undefined) }`;
      const globals = `{ document: { body: { textContent: 'A page' } }, orreryScreen: () => [], window: { scrollTo() {} }, orreryCheck: Object.assign(() => ["contrast", "fits-window"].map((rule) => ({ rule, pass: true, count: 0, items: [] })), { popups: { visibleTriggers: () => [] } }) }`;
      writeFileSync(pw, `Object.assign(globalThis, ${globals});\nmodule.exports = { chromium: { launch: async () => ({ close: async () => {}, newContext: async ({ viewport, colorScheme }) => ({ close: async () => {}, newPage: async () => (${page}) }) }) } };\n`);
      return spawnSync(process.execPath, [join(import.meta.dirname, "check.mjs"), ...args], { encoding: "utf8", env: { ...process.env, ORRERY_PLAYWRIGHT: pw } });
    };
    const refused = "throw new Error('net::ERR_FILE_NOT_FOUND');";
    const bad = cli(refused, "no-such-page.html");
    expect([bad.status, bad.stderr]).toEqual([1, ""]);
    expect(bad.stdout).toMatch(/^FAIL {2}no-such-page\.html/m);
    expect(bad.stdout).toMatch(/^ {2}load error: net::ERR_FILE_NOT_FOUND$/m);
    const json = cli(refused, "no-such-page.html", "--json");
    expect([json.status, JSON.parse(json.stdout)[0].pass]).toEqual([1, false]);
    const good = cli("", "page.html");
    expect([good.status, good.stderr]).toEqual([0, ""]);
    expect(good.stdout).toMatch(/^PASS {2}page\.html/m);
    // By default it looks in both themes at both widths, and one bad window or one bad page of several is enough.
    for (const [theme, width] of [["light", 375], ["light", 1280], ["dark", 375], ["dark", 1280]]) expect(cli(`if (colorScheme === "${theme}" && viewport.width === ${width}) throw new Error("boom");`, "page.html").status, `${theme}@${width}`).toBe(1);
    expect(cli('if (url.endsWith("b.html")) throw new Error("boom");', "a.html", "b.html", "c.html").status).toBe(1);
    // Asked for one theme or one width, it looks there and nowhere else.
    const only = "if (!(colorScheme === 'dark' && viewport.width === 500)) throw new Error('boom');";
    expect([cli(only, "page.html", "--theme", "dark", "--widths", "500").status, cli(only, "page.html", "--theme", "light", "--widths", "500").status, cli(only, "page.html", "--theme", "dark").status]).toEqual([0, 1, 1]);
    for (const args of [[], ["--theme", "blue", "a.html"], ["a.html", "--tokens"], ["a.html", "--brand", "--json"], ["a.html", "--fast"], ["a.html", "--brand", "no-such-brand.json"]]) { const r = cli("", ...args); expect([r.status, r.stdout], args.join(" ")).toEqual([2, ""]); }
  });
});
