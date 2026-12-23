// The page checker's runner (check.mjs) with a stand-in for Playwright, so no browser runs: what a page that never loads, one bad window
// out of four, a weak focus ring or a popup off the screen does to the verdict and to the exit code.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
// @ts-expect-error plain .mjs module with no types
import { checkPages } from "./check.mjs";

// Some of these start a process; a busy runner must not turn that into a failure.
vi.setConfig({ testTimeout: 120000 });
const RULES = ["token-colors", "literal-values", "one-shadow", "muted-on-layer2", "contrast", "fits-window", "no-edge-bands", "no-emoji-icons"];
type Window = { theme: string; width: number };
type Script = {
  goto?: (w: Window) => void;
  rules?: (w: Window) => Record<string, string[]>;
  focus?: (w: Window) => object | null;
  popup?: (w: Window) => { selector: string; detail: string }[];
};

/** A `playwright` whose pages answer from a script instead of rendering. */
function stub(script: Script, seen: string[] = []) {
  const newPage = (w: Window) => {
    let tabs = 0;
    return {
      goto: async () => { seen.push(`${w.theme}@${w.width}`); script.goto?.(w); },
      url: () => "file:///page.html",
      keyboard: { press: async () => { tabs++; } },
      waitForTimeout: async () => {},
      locator: () => ({ click: async () => {} }),
      // check.mjs passes page code as functions; which one it is shows in what it names.
      evaluate: async (fn: unknown, arg?: unknown) => {
        const text = String(fn);
        if (arg !== undefined) {
          const bad = script.rules?.(w) ?? {};
          return RULES.map((rule) => ({ rule, pass: !bad[rule], count: bad[rule]?.length ?? 0, items: (bad[rule] ?? []).map((detail) => ({ selector: "p", detail })) }));
        }
        if (typeof fn === "string") return undefined;
        if (text.includes("orreryCheck.focus")) return (tabs === 1 && script.focus?.(w)) || { end: true };
        if (text.includes("visibleTriggers")) return script.popup ? 1 : 0;
        if (text.includes("offscreen")) return { bad: script.popup?.(w) ?? [], changed: 0 };
        return undefined;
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

const tmp = mkdtempSync(join(tmpdir(), "page-check-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

describe("page checker runner", () => {
  it("a page with nothing to report passes, after a look in both themes at both widths", async () => {
    const seen: string[] = [];
    const [r] = await checkPages(["page.html"], { pw: stub({}, seen) });
    expect(r).toMatchObject({ pass: true, loadError: null });
    expect(r.rules.map((x: { rule: string }) => x.rule)).toEqual(RULES);
    expect(seen.sort()).toEqual(["dark@1280", "dark@375", "light@1280", "light@375"]);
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
  });

  it("the command exits 1 and prints FAIL for a page that does not load, and 0 for one that passes", () => {
    const cli = (goto: string, ...args: string[]) => {
      const pw = join(tmp, "playwright.cjs");
      const page = `{ goto: async (url) => { ${goto} }, url: () => 'x', keyboard: { press: async () => {} }, waitForTimeout: async () => {}, evaluate: async (fn, arg) => arg !== undefined ? ${JSON.stringify(RULES)}.map((rule) => ({ rule, pass: true, count: 0, items: [] })) : typeof fn === 'function' && /visibleTriggers/.test(fn) ? 0 : { end: true } }`;
      writeFileSync(pw, `module.exports = { chromium: { launch: async () => ({ close: async () => {}, newContext: async ({ viewport, colorScheme }) => ({ close: async () => {}, newPage: async () => (${page}) }) }) } };\n`);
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
    expect(cli("").status).toBe(2);
  });
});
