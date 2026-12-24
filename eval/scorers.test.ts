// The lane 1 scorers with no browser and no model. `npm run eval:selftest` proves them on whole pages in Chromium; this pins what each
// one counts, so a scorer that stops looking fails `npm test`. The render scorer runs against a stand-in page and a stand-in axe.
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const axe = vi.hoisted(() => ({ tags: [] as string[][], violations: (_brand: string): object[] => [] }));
vi.mock("@axe-core/playwright", () => ({
  default: class {
    page: { brand: string };
    constructor({ page }: { page: { brand: string } }) { this.page = page; }
    withTags(tags: string[]) { axe.tags.push(tags); return this; }
    async analyze() { return { violations: axe.violations(this.page.brand) }; }
  },
}));

// @ts-expect-error plain .mjs module with no types
import { BRANDS, EVAL, REPO, RESULTS, SCORERS, scenarios } from "./lib/common.mjs";
// @ts-expect-error plain .mjs module with no types
import { render } from "./lib/render.mjs";
// @ts-expect-error plain .mjs module with no types
import { scoreCell } from "./lib/score.mjs";
// @ts-expect-error plain .mjs module with no types
import { catalog, kitOnly, literals, typecheck } from "./lib/scorers.mjs";

// Some of these start a process; a busy runner must not turn that into a failure.
vi.setConfig({ testTimeout: 120000 });
type Score = { score: number; pass: boolean; details: string[] };
// Under eval/results (gitignored) and inside the repo, where a scored cell lives, so types and node_modules resolve.
mkdirSync(RESULTS, { recursive: true });
const tmp = mkdtempSync(join(RESULTS, ".unit-scorers-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));
let n = 0;
function cell(source: string | null) {
  const dir = join(tmp, String(++n));
  mkdirSync(dir);
  if (source !== null) writeFileSync(join(dir, "solution.tsx"), source);
  return dir;
}
const page = (jsx: string, from = 'import { Button, Dialog, IconButton, Image, Tabs } from "./kit";') => cell(`${from}\nexport default function Page() {\n  return <div>${jsx}</div>;\n}\n`);
const fixture = (name: string) => cell(readFileSync(join(EVAL, "fixtures/bad", `${name}.tsx`), "utf8"));
const reference = (id: string) => cell(readFileSync(join(EVAL, "scenarios", id, "reference.tsx"), "utf8"));
const STATIC: Record<string, (dir: string) => Score> = { "kit-only": kitOnly, literals, typecheck, catalog };

describe("eval lane 1: static scorers", () => {
  it("a page is seen in every mode of brand orrery, and in another brand", () => {
    const modes = readdirSync(join(REPO, "tokens/brands/orrery/modes")).map((f) => `orrery-${f.split(".")[0]}`);
    expect(BRANDS).toEqual(expect.arrayContaining(modes));
    expect(BRANDS.filter((b: string) => !modes.includes(b))).not.toEqual([]);
  });

  for (const [name, score] of Object.entries(STATIC)) {
    it(`${name}: every reference gets full marks and the bad fixture does not`, () => {
      // One run of tsc is slow, and the cell total below already types a reference.
      for (const s of name === "typecheck" ? [] : scenarios()) expect(score(reference(s.id)), s.id).toEqual({ score: 1, pass: true, details: [] });
      const bad = score(fixture(name));
      expect(bad.pass).toBe(false);
      expect(bad.score).toBeLessThan(1);
      expect(bad.details.length).toBeGreaterThan(0);
    });
  }

  it("a solution that uses nothing from the kit scores zero on both kit scorers", () => {
    for (const dir of [page("Hello"), page("Hello", ""), page("<Button>Go</Button>", 'const Button = "b";'), cell("export default () => null;\n")]) {
      for (const score of [kitOnly, catalog]) {
        const r: Score = score(dir);
        expect([r.score, r.pass, r.details.length > 0]).toEqual([0, false, true]);
      }
    }
  });

  it("kit-only counts each raw control and each foreign import against the kit uses", () => {
    for (const tag of ["button", "input", "textarea", "select", "option", "dialog"]) expect(kitOnly(page(`<Button>Go</Button><${tag} />`)), tag).toMatchObject({ score: 0.5, pass: false });
    expect(kitOnly(page("<Button>Go</Button>", 'import { Button } from "./kit";\nimport { motion } from "motion/react";'))).toMatchObject({ score: 0.5, pass: false });
    expect(kitOnly(page("<Button>Go</Button><Button>Stop</Button><button /><input />"))).toMatchObject({ score: 0.5, pass: false });
    expect(kitOnly(page("<Button>Go</Button>", 'import { useState } from "react";\nimport { Button } from "./kit";\nimport "./kit/kit.css";'))).toEqual({ score: 1, pass: true, details: [] });
    // A kit component imported from anywhere but ./kit is not a kit use.
    expect(kitOnly(page("<Button>Go</Button>", 'import { Button } from "./kit/button/Button";')).score).toBe(0);
  });

  it("literals scores one over one plus the findings", () => {
    expect(literals(page('<p style={{ color: "#fff" }}>a</p>'))).toMatchObject({ score: 1 / 2, pass: false });
    expect(literals(page('<p style={{ color: "#fff", background: "red" }}>a</p>'))).toMatchObject({ score: 1 / 3, pass: false });
    // A file the source checker cannot parse is a finding, not a clean file.
    expect(literals(cell("export default function ( {"))).toMatchObject({ pass: false });
    // Nor is a checker that could not run: here a `node` that only reports it cannot start.
    const bin = join(tmp, "bin");
    mkdirSync(bin);
    writeFileSync(join(bin, "node"), "#!/bin/sh\necho 'rules:check: cannot load the typescript package' >&2\nexit 2\n", { mode: 0o755 });
    vi.stubEnv("PATH", bin);
    try { expect(literals(page("<Button>Go</Button>"))).toMatchObject({ score: 1 / 2, pass: false }); } finally { vi.unstubAllEnvs(); }
  });

  it("catalog flags a wrong component, part, prop, value, nesting, missing prop and missing part, and says which", () => {
    const CASES: [string, RegExp][] = [
      ['<Button variant="loud">Go</Button>', /Button variant="loud" is not one of \w+(?:, \w+)+/],
      ["<Dialog.CloseIcon glow />", /Dialog\.CloseIcon has no prop "glow" in the catalog/],
      ['<Dialog.CloseIcon className="a" />', /Dialog\.CloseIcon takes no className/],
      ["<Dialog>Go</Dialog>", /Dialog is a compound component; use its parts/],
      ["<Dialog.Hat />", /Dialog\.Hat is not a part in the catalog/],
      ['<Tabs.Tab value="a">A</Tabs.Tab>', /Tabs\.Tab must sit inside/],
      ["<IconButton />", /IconButton needs one of:/],
      ['<Image src="a.png" />', /Image is missing required prop "alt"/],
      ["<Dialog.Root><Dialog.Trigger>Open</Dialog.Trigger></Dialog.Root>", /^Dialog\.Title is a required part and is missing$/],
    ];
    for (const [jsx, says] of CASES) {
      const r: Score = catalog(page(jsx));
      expect(r.pass, jsx).toBe(false);
      expect(r.score, jsx).toBeLessThan(1);
      expect(r.details.join("\n"), jsx).toMatch(new RegExp(says.source, "m"));
    }
    const unknown: Score = catalog(page("<Fancy />", 'import { Fancy } from "./kit";'));
    expect(unknown).toMatchObject({ score: 0, pass: false });
    expect(unknown.details[0]).toMatch(/Fancy is not in the catalog/);
    expect(catalog(page('<Button variant="primary">Go</Button>'))).toEqual({ score: 1, pass: true, details: [] });
  });

  it("catalog judges a kit component under the name it was imported as, and leaves alone what it cannot know", () => {
    const from = (names: string) => `import { ${names} } from "./kit";`;
    const says = (jsx: string, imp?: string) => (catalog(page(jsx, imp)) as Score).details.map((d) => d.replace(/^\d+ /, ""));
    expect(says('<B variant="loud">Go</B>', from("Button as B"))).toEqual([expect.stringMatching(/^B variant="loud" is not one of \w/)]);
    expect(says("<D.Root><D.Trigger>Open</D.Trigger></D.Root>", from("Dialog as D"))).toContain("Dialog.Title is a required part and is missing");
    expect(kitOnly(page("<B>Go</B>", from("Button as B")))).toEqual({ score: 1, pass: true, details: [] });
    // A spread may hold anything; a handler, a key and an aria attribute are React's; a value that is no string is the type checker's.
    for (const jsx of ["<Image {...p} />", "<IconButton {...p} />", '<Button key="a" ref={r} style={s} id="a" onClick={f} aria-busy data-x="1">Go</Button>', "<Button variant={v}>Go</Button>", "<Button className=\"a\" formNoValidate>Go</Button>", "<div><p /></div><Button>Go</Button>"]) expect(says(jsx), jsx).toEqual([]);
    // CloseIcon passes nothing on, so there a prop is React's, the catalog's or a mistake.
    for (const p of ["key", "ref", "style", "id", "render"]) expect(says(`<Dialog.CloseIcon ${p}={x} />`).filter((d) => d.includes("has no prop")), p).toEqual([]);
    for (const p of ["aria-hidden", "data-x", "onClick"]) expect(says(`<Dialog.CloseIcon ${p}="x" />`).filter((d) => d.includes("has no prop")), p).toEqual([]);
    for (const p of ["href", "once", "variant"]) expect(says(`<Dialog.CloseIcon ${p}="x" />`), p).toContainEqual(expect.stringContaining(`has no prop "${p}"`));
    expect(says('<Image src="a.png" alt="A" />')).toEqual([]);
    for (const [jsx, need] of [['<IconButton icon="close" />', 1], ['<IconButton aria-label="Close" />', 1], ['<IconButton icon="close" aria-label="Close" />', 0], ['<IconButton icon="close" aria-labelledby="t" />', 0]] as const) expect(says(jsx).length, jsx).toBe(need);
    // A part may sit any depth inside the one it needs, and inside another component's part it does not.
    const tabs = (tab: string) => `<Tabs.Root><Tabs.List><Tabs.Tab value="a">A</Tabs.Tab></Tabs.List><Tabs.Panel value="a">A</Tabs.Panel>${tab}</Tabs.Root>`;
    expect(says(tabs("<Tabs.List><div><div><Tabs.Tab value=\"b\">B</Tabs.Tab></div></div></Tabs.List>"))).toEqual([]);
    expect(says(tabs('<Tabs.Tab value="b">B</Tabs.Tab>'))).toEqual(["Tabs.Tab must sit inside Tabs.List"]);
    // One miss in many checks costs its share, not the whole score.
    const r: Score = catalog(page('<Button variant="loud">Go</Button><Button variant="primary">Go</Button><Button size="s">Go</Button>'));
    expect(r.score).toBeGreaterThan(0.5);
    expect(r.score).toBeLessThan(1);
  });
});

/** Stands in for the browser: each page remembers its brand, and a script says what goes wrong on it. */
function browser(script: { load?: (brand: string) => string | undefined; error?: (brand: string) => string | undefined; goto?: (brand: string) => void; click?: (name: string) => void } = {}) {
  const opened: string[] = [], clicked: string[] = [];
  const newPage = async () => {
    const on: Record<string, (e: Error) => void> = {};
    const p = {
      brand: "",
      on: (name: string, fn: (e: Error) => void) => { on[name] = fn; },
      goto: async (url: string) => {
        p.brand = new URL(url).searchParams.get("brand")!;
        opened.push(p.brand);
        script.goto?.(p.brand);
        const thrown = script.error?.(p.brand);
        if (thrown) on.pageerror?.(new Error(thrown));
      },
      waitForFunction: async () => {},
      evaluate: async () => script.load?.(p.brand),
      waitForTimeout: async () => {},
      getByRole: (_role: string, { name }: { name: string }) => ({ first: () => ({ click: async () => { clicked.push(`${p.brand}: ${name}`); script.click?.(name); } }) }),
    };
    return p;
  };
  return { opened, clicked, rs: { url: "http://127.0.0.1:1", browser: { newContext: async () => ({ newPage, close: async () => {} }) } } };
}
const violation = (id: string) => ({ id, impact: "serious", nodes: [{ target: ["p"] }] });

describe("eval lane 1: render scorer", () => {
  beforeEach(() => { axe.tags.length = 0; axe.violations = () => []; });

  it("looks at every brand, runs the steps in each, and asks axe for WCAG A and AA up to 2.2", async () => {
    const b = browser();
    expect(await render(b.rs, page("x"), { steps: [{ role: "button", name: "Open" }] })).toEqual({ score: 1, pass: true, details: [] });
    expect(b.opened).toEqual(["orrery-light", "orrery-dark", "solar"]);
    expect(b.clicked).toEqual(["orrery-light: Open", "orrery-dark: Open", "solar: Open"]);
    expect(axe.tags).toHaveLength(3);
    for (const t of axe.tags) expect([...t].sort()).toEqual(["wcag21a", "wcag21aa", "wcag22aa", "wcag2a", "wcag2aa"]);
  });

  it("a failure in any one brand costs a third and the pass, whatever kind it is", async () => {
    for (const bad of ["orrery-light", "orrery-dark", "solar"]) {
      const only = <T,>(v: T) => (brand: string) => (brand === bad ? v : undefined);
      axe.violations = (brand) => (brand === bad ? [violation("color-contrast")] : []);
      const seen = [await render(browser().rs, page("x"), {})];
      axe.violations = () => [];
      seen.push(
        await render(browser({ error: only("x is not a function") }).rs, page("x"), {}),
        await render(browser({ load: only("SyntaxError: bad") }).rs, page("x"), {}),
        await render(browser({ goto: (brand) => { if (brand === bad) throw new Error("net::ERR_ABORTED"); } }).rs, page("x"), {}),
      );
      for (const r of seen) {
        expect(r.score).toBeCloseTo(2 / 3);
        expect(r.pass).toBe(false);
        expect(r.details).toHaveLength(1);
        expect(r.details[0]).toMatch(new RegExp(`^${bad}: `));
      }
    }
  });

  it("a step whose target is missing fails every brand", async () => {
    const b = browser({ click: () => { throw new Error("locator.click: Timeout 4000ms exceeded"); } });
    expect(await render(b.rs, page("x"), { steps: [{ role: "button", name: "Open" }] })).toMatchObject({ score: 0, pass: false });
  });

  it("a cell's total is the mean of the five scorers, and a run that wrote nothing scores zero on each", async () => {
    const good = await scoreCell(reference(scenarios()[0].id), {}, browser().rs);
    expect(SCORERS.map((s: string) => good[s].score)).toEqual([1, 1, 1, 1, 1]);
    expect(good.total).toBe(1);
    axe.violations = () => [violation("label")];
    const plain = await scoreCell(page("Hello", ""), {}, browser().rs);
    expect(SCORERS.map((s: string) => plain[s].score)).toEqual([0, 1, 1, 0, 0]);
    expect(plain.total).toBeCloseTo(2 / 5);
    const none = await scoreCell(cell(null), {}, browser().rs);
    expect(none.total).toBe(0);
    for (const s of SCORERS) expect(none[s]).toMatchObject({ score: 0, pass: false });
  });
});
