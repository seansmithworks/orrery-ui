import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs module with no types
import { checkTree, MAX_DEPTH, MAX_NODES } from "./check.mjs";

const catalog = JSON.parse(readFileSync(new URL("../kit/catalog.json", import.meta.url), "utf8"));
const dir = new URL("./examples/", import.meta.url);
const load = (f: string) => JSON.parse(readFileSync(new URL(f, dir), "utf8"));
const files = readdirSync(dir).filter((f) => f.endsWith(".json"));

describe("gen/check: valid trees", () => {
  for (const f of files.filter((f) => f.startsWith("valid-"))) {
    it(f, () => {
      const r = checkTree(load(f), catalog);
      expect(r.errors).toEqual([]);
      expect(r.ok).toBe(true);
    });
  }
});

describe("gen/check: invalid trees", () => {
  for (const f of files.filter((f) => f.startsWith("invalid-"))) {
    const rule = /^invalid-(r\d+)/.exec(f)![1].toUpperCase();
    it(`${f} fails ${rule} only`, () => {
      const r = checkTree(load(f), catalog);
      expect(r.ok).toBe(false);
      expect([...new Set(r.errors.map((e: { rule: string }) => e.rule))]).toEqual([rule]);
    });
  }

  it("names close matches for an unknown type", () => {
    const r = checkTree({ brand: "orrery", root: { type: "Stak" } }, catalog);
    expect(r.errors[0].message).toContain("close matches: Stack");
  });

  const root = (n: unknown) => ({ brand: "orrery", root: n });
  const rules = (r: { errors: { rule: string }[] }) => r.errors.map((e) => e.rule);

  it("rejects inherited type names", () => {
    for (const type of ["toString", "constructor"]) {
      const r = checkTree(root({ type, text: "x" }), catalog);
      expect(r.ok).toBe(false);
      expect(rules(r)).toEqual(["R1"]);
    }
  });

  it("rejects __proto__ and inherited prop names", () => {
    for (const props of ['{"__proto__":{"a":1}}', '{"hasOwnProperty":1}']) {
      const r = checkTree(root({ type: "Button", text: "Go", props: JSON.parse(props) }), catalog);
      expect(r.ok).toBe(false);
      expect(rules(r)).toContain("R2");
    }
  });

  it("returns errors for a 900-deep tree without throwing", () => {
    let node: unknown = { type: "Stack" };
    for (let i = 0; i < 900; i++) node = { type: "Stack", children: [node, { type: "Nope" }] };
    const r = checkTree(root(node), catalog);
    expect(r.ok).toBe(false);
    expect(rules(r)).toContain("R1");
  });

  it("flags a text that is wholly a colour literal", () => {
    const r = checkTree(root({ type: "Chip", text: "#ff0000" }), catalog);
    expect(rules(r)).toEqual(["R8"]);
  });

  it("does not flag prose that mentions a colour", () => {
    const r = checkTree(root({ type: "Chip", text: "The colour #ff0000 is red." }), catalog);
    expect(r.errors).toEqual([]);
  });

  it("says data must be an array of objects when chart rows are not objects", () => {
    const r = checkTree(root({ type: "LineChart", props: { data: [1, 2, 3], x: "a", y: "b" } }), catalog);
    const msgs = r.errors.map((e: { message: string }) => e.message).join("\n");
    expect(msgs).toContain("array of objects");
    expect(msgs).not.toContain("fields .");
  });

  const nest = (depth: number) => {
    let node: unknown = { type: "Stack" };
    for (let i = 1; i < depth; i++) node = { type: "Stack", children: [node] };
    return root(node);
  };

  it("allows depth 32 and refuses 33 with one R9 error", () => {
    expect(MAX_DEPTH).toBe(32);
    expect(checkTree(nest(32), catalog).ok).toBe(true);
    expect(rules(checkTree(nest(33), catalog))).toEqual(["R9"]);
  });

  it("returns one size or depth error for a 20000-deep tree without throwing", () => {
    expect(rules(checkTree(nest(20000), catalog))).toEqual(["R10"]);
  });

  const wide = (n: number, kid: unknown) =>
    root({ type: "Card.Root", children: [{ type: "Card.Body", children: [{ type: "Stack", children: Array(n).fill(kid) }] }] });

  it("allows 2000 nodes and refuses 2001 with one R10 error", () => {
    expect(MAX_NODES).toBe(2000);
    expect(rules(checkTree(wide(1997, "s"), catalog))).toEqual([]);
    expect(rules(checkTree(wide(1998, "s"), catalog))).toEqual(["R10"]);
  });

  it("refuses a 100000-character type quickly, with no suggestions", () => {
    const t0 = performance.now();
    const r = checkTree(root({ type: "Stack" + "a".repeat(100000) }), catalog);
    expect(rules(r)).toEqual(["R1"]);
    expect(performance.now() - t0).toBeLessThan(1000);
  });

  it("reads sizes the same way and stays fast on a long digit run", () => {
    const size = (v: string) => rules(checkTree(root({ type: "Checkbox", text: "x", props: { name: v } }), catalog));
    for (const v of ["12px", "1.5rem", ".5em", "-4px", " 0.25vh "]) expect(size(v)).toEqual(["R8"]);
    for (const v of ["12", "1.5", "v1.5px", "px", "a-4px", "pad -4px"]) expect(size(v)).toEqual([]);
    const t0 = performance.now();
    expect(size(" " + "1".repeat(100000))).toEqual([]);
    expect(performance.now() - t0).toBeLessThan(1000);
  });

  it("returns R10 for 200000 siblings without throwing", () => {
    expect(rules(checkTree(wide(200000, "s"), catalog))).toEqual(["R10"]);
    expect(rules(checkTree(wide(200000, { type: "Stack" }), catalog))).toEqual(["R10"]);
  });
});

describe("gen/check: R11 Figure change", () => {
  const fig = (props: Record<string, unknown>) => ({
    brand: "orrery",
    root: { type: "Figure", props: { value: 213, label: "Signups", ...props } },
  });
  const rules = (r: { errors: { rule: string }[] }) =>
    r.errors.map((e) => e.rule);

  it("passes a fraction and the 500% boundary", () => {
    for (const change of [0.042, -0.12, 5, -5, 0])
      expect(checkTree(fig({ change }), catalog).errors).toEqual([]);
  });
  it("refuses an absolute delta in percent mode at its path, with the fix", () => {
    const r = checkTree(fig({ change: -81, changeLabel: "vs Jul" }), catalog);
    expect(rules(r)).toEqual(["R11"]);
    expect(r.errors[0].path).toBe("$.root.props.change");
    expect(r.errors[0].message).toBe(
      'Figure change is a fraction (0.042 draws +4.2%); -81 would draw -8,100%. Divide by 100 for a percent, or set changeAs: "number" for an absolute change.',
    );
    expect(rules(checkTree(fig({ change: 5.01 }), catalog))).toEqual(["R11"]);
    expect(
      rules(checkTree(fig({ change: -4794, changeAs: "percent" }), catalog)),
    ).toEqual(["R11"]);
  });
  it("passes any amount with changeAs number", () => {
    expect(
      checkTree(fig({ change: -81, changeAs: "number" }), catalog).errors,
    ).toEqual([]);
    expect(
      checkTree(fig({ change: -4794, changeAs: "number" }), catalog).errors,
    ).toEqual([]);
  });
  it("reads the mode from changeFormat when a tree carries one", () => {
    const pct = { style: "percent" };
    expect(rules(checkTree(fig({ change: -81, changeAs: "number", changeFormat: pct }), catalog))).toEqual(["R11"]);
    expect(rules(checkTree(fig({ change: 0.118, changeFormat: pct }), catalog))).toEqual([]);
    expect(rules(checkTree(fig({ change: -81, changeFormat: { maximumFractionDigits: 0 } }), catalog))).toEqual([]);
  });

  it("refuses a changeAs outside the enum, and non-finite numbers", () => {
    expect(
      rules(checkTree(fig({ change: 0.1, changeAs: "absolute" }), catalog)),
    ).toEqual(["R2"]);
    for (const v of [NaN, Infinity])
      expect(rules(checkTree(fig({ value: v }), catalog))).toEqual(["R2"]);
  });
});

describe("gen/check: R8 on display text", () => {
  const root = (n: unknown) => ({ brand: "orrery", root: n });
  const rules = (r: { errors: { rule: string }[] }) => r.errors.map((e) => e.rule);
  const props = (type: string, p: Record<string, unknown>, extra: Record<string, unknown> = {}) => root({ type, props: p, ...extra });
  const prose = "Wants the logo in #ff3366 at 48px, says it pops";
  const cases: [string, () => unknown][] = [
    ["RowList.Row secondary", (v = prose) => root({ type: "RowList.Root", children: [{ type: "RowList.Row", props: { title: "Ana", secondary: v } }] })],
    ["Figure label", (v = prose) => props("Figure", { value: 4, label: v })],
    ["Callout title", (v = prose) => props("Callout", { title: v }, { text: "Body" })],
    ["Image alt", (v = prose) => props("Image", { src: "a.png", alt: v })],
    ["DataList.Item value", (v = prose) => root({ type: "DataList.Root", children: [{ type: "DataList.Item", props: { label: "Brief", value: v } }] })],
    ["Select placeholder", (v = prose) => root({ type: "Select.Root", children: [{ type: "Select.Trigger", props: { placeholder: v } }] })],
  ];
  for (const [name, build] of cases) {
    it(`${name}: a sentence that mentions a colour and a size passes R8`, () => {
      expect(rules(checkTree((build as (v?: string) => unknown)(), catalog)).filter((r: string) => r === "R8")).toEqual([]);
    });
    for (const lit of ["#ff0000", "12px", "rgb(255, 0, 0)"]) {
      it(`${name}: the whole value ${lit} is still R8`, () => {
        expect(rules(checkTree((build as (v?: string) => unknown)(lit), catalog))).toContain("R8");
      });
    }
  }

  it("an enum prop given 12px still fails, with R2 and R8", () => {
    const r = checkTree(props("Stack", { gap: "12px" }), catalog);
    expect(r.ok).toBe(false);
    expect([...new Set(rules(r))].sort()).toEqual(["R2", "R8"]);
  });

  it("an enum prop given a colour inside a sentence still fails R8", () => {
    expect(rules(checkTree(props("Stack", { gap: "go #ff3366" }), catalog))).toContain("R8");
  });
});

describe("gen/check: R12 address props", () => {
  const img = (src: unknown) => ({ brand: "orrery", root: { type: "Image", props: { src, alt: "Chart" } } });
  const row = (href: unknown) => ({
    brand: "orrery",
    root: { type: "RowList.Root", children: [{ type: "RowList.Row", props: { title: "Open", href } }] },
  });
  const nav = (href: unknown) => ({
    brand: "orrery",
    root: { type: "NavList.Root", props: { "aria-label": "Main" }, children: [{ type: "NavList.Item", props: { href }, children: ["Home"] }] },
  });
  // TabBar.Item requires an icon element a tree cannot hold, so only its R12 errors are compared.
  const tab = (href: unknown) => ({
    brand: "orrery",
    root: { type: "TabBar.Root", children: [{ type: "TabBar.Item", props: { href }, children: ["Home"] }] },
  });
  const r12 = (r: { errors: { rule: string }[] }) => r.errors.filter((e) => e.rule === "R12");

  const relative = ["img/a.jpg", "./a", "../a", "/orders/12", "/orders/12?x=1#top", "?x=1", "#top", "/a:b", "a/b:c", "img/a%20b.jpg", "  img/a.jpg  "];
  const httpsOk = [
    "https://example.com/x",
    "HTTPS://Example.com",
    "https://例え.jp/",
    "https://xn--r8jz45g.jp/",
    "https://example.com:8443/a?b#c",
  ];
  const refusedEverywhere = [
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    " \tjavascript:alert(1)",
    "\u0001javascript:alert(1)",
    "java\tscript:alert(1)",
    "java\nscript:alert(1)",
    "java\r\nscript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:x",
    "blob:https://a.example/b",
    "file:///etc/passwd",
    "http://a.example/",
    "mailto:a@b.example",
    "tel:+15551234",
    "a:b",
    "//evil.example",
    "/\\evil.example",
    "\\\\evil.example",
    "/\t/evil.example",
    "",
    "   ",
    "%6Aavascript:alert(1)",
    "java%09script:alert(1)",
    "%2F%2Fevil.example",
    "&#106;avascript:alert(1)",
    "javascript&colon;alert(1)",
    "https:example.com",
    "https:/example.com",
    "https://",
    "https://user:pass@example.com/",
    "https://example.com\\@evil.example/",
    "https:\\\\evil.example",
    "a".repeat(2049),
  ];

  it("passes relative references for an image and every link prop", () => {
    for (const v of relative) {
      expect(r12(checkTree(img(v), catalog)), v).toEqual([]);
      expect(checkTree(row(v), catalog).errors, v).toEqual([]);
      expect(checkTree(nav(v), catalog).errors, v).toEqual([]);
      expect(r12(checkTree(tab(v), catalog)), v).toEqual([]);
    }
    expect(checkTree(img("a".repeat(2048)), catalog).errors).toEqual([]);
  });

  it("passes https addresses for links only", () => {
    for (const v of httpsOk) {
      expect(checkTree(row(v), catalog).errors, v).toEqual([]);
      expect(checkTree(nav(v), catalog).errors, v).toEqual([]);
      expect(r12(checkTree(tab(v), catalog)), v).toEqual([]);
      const r = checkTree(img(v), catalog);
      expect(r.errors.map((e: { rule: string }) => e.rule), v).toEqual(["R12"]);
    }
  });

  it("refuses unsafe values on every prop with R12 only, at the prop's path", () => {
    for (const v of refusedEverywhere) {
      const cases: [unknown, string][] = [
        [img(v), "$.root.props.src"],
        [row(v), "$.root.children[0].props.href"],
        [nav(v), "$.root.children[0].props.href"],
        [tab(v), "$.root.children[0].props.href"],
      ];
      for (const [tree, path] of cases) {
        const r = checkTree(tree, catalog);
        const got = r12(r);
        expect(got.map((e: { path: string }) => e.path), JSON.stringify(v.slice(0, 30))).toEqual([path]);
        if (!(tree as { root: { type: string } }).root.type.startsWith("TabBar"))
          expect(r.errors.map((e: { rule: string }) => e.rule)).toEqual(["R12"]);
      }
    }
  });

  it("gives a message a model can act on", () => {
    expect(checkTree(img("https://evil.example/x.png"), catalog).errors).toEqual([
      {
        path: "$.root.props.src",
        rule: "R12",
        message: 'Prop "src" at $.root.props.src is "https://evil.example/x.png"; images take a relative path such as img/chart.png.',
      },
    ]);
    expect(checkTree(row("javascript:alert(1)"), catalog).errors[0].message).toBe(
      'Prop "href" at $.root.children[0].props.href is "javascript:alert(1)"; links take a relative path such as /orders/12 or an https:// address with a host and no user name.',
    );
    const long = checkTree(img(`x:${"y".repeat(500)}`), catalog).errors[0].message;
    expect(long.length).toBeLessThan(220);
  });

  it("leaves a non-string value to R2", () => {
    for (const v of [5, null, ["a"], { a: 1 }, true]) {
      expect(checkTree(img(v), catalog).errors.map((e: { rule: string }) => e.rule)).toEqual(["R2"]);
    }
  });

  it("is linear: 100,000-character values finish in under 250 ms", () => {
    const shapes = [
      " ".repeat(100000) + "x",
      "x" + " ".repeat(100000),
      "\t".repeat(100000),
      "a".repeat(100000),
      "/".repeat(100000),
      "%".repeat(100000),
      "a%41".repeat(25000),
      "&#1;".repeat(25000),
      "a:".repeat(50000),
      "https://" + "a".repeat(100000),
    ];
    for (const v of shapes) {
      const t = performance.now();
      const r = checkTree(row(v), catalog);
      expect(performance.now() - t).toBeLessThan(250);
      expect(r12(r)).toHaveLength(1);
    }
    // The cap is what bounds work; also hold at the cap itself.
    for (const v of [" ".repeat(2047) + "x", "%".repeat(2048), "&#1;".repeat(512), "a%41".repeat(512)]) {
      const t = performance.now();
      checkTree(row(v), catalog);
      expect(performance.now() - t).toBeLessThan(250);
    }
  });
});

describe("gen/check: error size", () => {
  const big = 2_000_000;
  const longest = (tree: unknown) => {
    const r = checkTree(tree, catalog);
    expect(r.ok).toBe(false);
    return Math.max(...r.errors.map((e) => Math.max(e.message.length, e.path.length)));
  };
  const node = (type: string, props: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
    brand: "orrery",
    root: { type, props, ...extra },
  });

  it("never copies a long value, key or type into an error", () => {
    const colour = `rgb(${"x".repeat(big)})`;
    const size = `${"1".repeat(big)}px`;
    for (const tree of [
      node("Image", { src: colour, alt: "a" }),
      node("Image", { src: size, alt: "a" }),
      node("RowList.Row", { title: "a", href: colour }),
      node("Stack", { gap: colour }),
      node("Stack", { gap: "y".repeat(big) }),
      node("Stack", { ["k".repeat(big)]: 1 }),
      node("Z".repeat(big), {}),
      node("Stack", {}, { action: "a".repeat(big) }),
      node("Stack", {}, { text: `#${"f".repeat(6)}` , children: [colour] }),
    ])
      expect(longest(tree)).toBeLessThanOrEqual(1201);
  });
});

// Each rule's cases one by one: the tree beside it is fine but for the one thing named, and the check says so and nothing else.
describe("gen/check: what each rule refuses, and what it lets by", () => {
  type Node = Record<string, unknown>;
  const errors = (root: unknown): { rule: string; path: string }[] => checkTree({ brand: "orrery", root }, catalog).errors;
  const says = (root: unknown) => errors(root).map((e) => `${e.rule} ${e.path}`);
  const n = (type: string, props?: Node, ...children: unknown[]): Node => ({ type, ...(props && { props }), ...(children.length && { children }) });
  const table = (rows: Node[]) => n("Table.Root", {}, n("Table.Head", {}, n("Table.Row", {}, n("Table.Header", {}, "Name"))), n("Table.Body", {}, ...rows));
  const row = n("Table.Row", {}, n("Table.Cell", {}, "Ada"));

  it("R1: a tree names a brand and one root node, and a node is an object or a string", () => {
    for (const tree of [null, [], "x", {}, { root: n("Stack") }, { brand: "", root: n("Stack") }, { brand: 1, root: n("Stack") }, { brand: "orrery", root: "Stack" }, { brand: "orrery", root: [n("Stack")] }]) expect(checkTree(tree, catalog).ok, JSON.stringify(tree)).toBe(false);
    for (const child of [1, true, null, [n("Text")]]) expect(says(n("Stack", {}, child)), JSON.stringify(child)).toEqual(["R1 $.root.children[0]"]);
    expect(says(n("Dialog"))).toEqual(["R1 $.root.type"]);
    expect(says(n("Dialog.Hat"))).toEqual(["R1 $.root.type"]);
    expect(says(n("Button.Label"))).toEqual(["R1 $.root.type"]);
  });

  it("R2: a node holds only its five keys, each of its own kind", () => {
    expect(says({ ...n("Stack"), id: "a" })).toEqual(["R2 $.root.id"]);
    expect(says({ type: "Stack", children: "Hello" })).toEqual(["R2 $.root.children"]);
    expect(says({ type: "Text", text: 12 })).toEqual(["R2 $.root.text"]);
    expect(says({ type: "Stack", props: ["gap"] })).toEqual(["R2 $.root.props"]);
  });

  it("R2: a prop is one the catalog lists, with a value of its type", () => {
    for (const [type, props] of [
      ["Button", { onClick: "alert(1)" }], ["Button", { "data-x": "1" }], ["Button", { id: "a" }], ["Button", { variant: "loud" }], ["Button", { variant: true }],
      ["Button", { loading: "true" }], ["Button", { loading: 1 }], ["Figure", { value: true }], ["Sparkline", { data: [1], summary: "Up", highlight: "0" }],
      ["Sparkline", { data: ["1"], summary: "Up" }], ["Sparkline", { data: 3, summary: "Up" }], ["Figure", { value: 1, label: { type: "Text" } }],
    ] as [string, Node][]) expect(errors(n(type, props)).map((e) => e.rule), JSON.stringify(props)).toEqual(["R2"]);
    expect(says(n("Button", { "aria-label": "Go", loading: true, variant: "primary" }, "Go"))).toEqual([]);
  });

  it("R3: required props, content, one of the prop sets, and every required part", () => {
    expect(says(n("Image", { src: "a.png" }))).toEqual(["R3 $.root.props"]);
    expect(says(n("Chip"))).toEqual(["R3 $.root.props"]);
    for (const chip of [n("Chip", {}, "New"), { type: "Chip", text: "New" }]) expect(says(chip)).toEqual([]);
    expect(says(n("IconButton", { icon: "close" }))).toEqual(["R3 $.root.props"]);
    expect(says(n("IconButton", { "aria-label": "Close" }))).toEqual(["R3 $.root.props"]);
    expect(says(n("IconButton", { icon: "close", "aria-label": "Close" }))).toEqual([]);
    const parts = { Trigger: "Open", Popup: "", Item: "One" };
    const select = (without?: string) => n("Select.Root", {}, ...(without === "Trigger" ? [] : [n("Select.Trigger", {}, parts.Trigger)]), ...(without === "Popup" ? [] : [n("Select.Popup", {}, ...(without === "Item" ? [] : [n("Select.Item", { value: "1" }, "One")]))]));
    expect(says(select())).toEqual([]);
    for (const part of ["Trigger", "Item"]) expect(says(select(part)), part).toEqual(["R3 $.root"]);
  });

  it("R4: a part sits inside the very part its entry names, not just inside its component", () => {
    expect(says(table([row]))).toEqual([]);
    expect(says(table([n("Table.Cell", {}, "Loose"), row]))).toEqual(["R4 $.root.children[1].children[0].type"]);
    const tabs = (tab: Node) => n("Tabs.Root", {}, n("Tabs.List", {}, n("Tabs.Tab", { value: "a" }, "A")), n("Tabs.Panel", { value: "a" }, "A"), tab);
    expect(says(tabs(n("Tabs.Tab", { value: "b" }, "B")))).toEqual(["R4 $.root.children[2].type"]);
  });

  it("R5: no function and no element; a chart accessor is a field every row has", () => {
    const chart = (props: Node) => n("LineChart", { summary: "Up", data: [{ d: 1, v: 2 }, { d: 2, v: 3 }], y: "v", ...props });
    expect(says(chart({ x: "d" }))).toEqual([]);
    expect(says(chart({ formatY: "(v) => v" }))).toEqual(["R5 $.root.props.formatY"]);
    expect(says(chart({ y: 1 }))).toEqual(["R5 $.root.props.y"]);
    expect(says(chart({ y: "w" }))).toEqual(["R5 $.root.props.y"]);
    expect(says(chart({ data: [{ v: 2 }, { w: 3 }] }))).toEqual(["R5 $.root.props.y"]);
    expect(says(n("Button", { variant: () => "primary" } as Node, "Go"))).toEqual(["R5 $.root.props.variant"]);
    const takesElement = (Object.entries(catalog.components) as [string, { parts?: Record<string, { props?: { properties: Record<string, Node> } }>; props?: { properties: Record<string, Node> } }][]).flatMap(([name, e]) =>
      Object.entries(e.parts ?? { "": e }).flatMap(([part, spec]) => Object.entries(spec.props?.properties ?? {}).filter(([, d]) => d["x-type"] === "element").map(([prop]) => [part ? `${name}.${part}` : name, prop])));
    expect(takesElement.length).toBeGreaterThan(0);
    for (const [type, prop] of takesElement) expect(errors(n(type, { [prop]: { type: "Text" } })).map((e) => e.rule), type).toContain("R5");
  });

  it("R6: an action is send, copy or retry, with something after the colon", () => {
    for (const ok of ["send:Hello", "copy:abc", "retry:last"]) expect(says({ ...n("Button", {}, "Go"), action: ok })).toEqual([]);
    for (const bad of ["open:https://a.example", "navigate:/x", "send", "send:", "SEND:x", ":x", "", 1, null, {}]) expect(says({ ...n("Button", {}, "Go"), action: bad }), String(bad)).toEqual(["R6 $.root.action"]);
  });

  it("R7: the second primary Button fails, wherever it sits", () => {
    const go = n("Button", { variant: "primary" }, "Go");
    expect(says(n("Stack", {}, go, n("Button", {}, "Stop")))).toEqual([]);
    expect(says(n("Stack", {}, n("Panel", {}, go), n("Panel", {}, go)))).toEqual(["R7 $.root.children[1].children[0].props.variant"]);
  });

  it("R8: className and style are refused on every type, whatever they hold", () => {
    for (const type of ["Stack", "Button", "Text"]) for (const props of [{ className: "p-4" }, { style: { color: "var(--text)" } }, { style: "color: red" }]) expect(errors(n(type, props)).map((e) => e.rule), JSON.stringify(props)).toEqual(["R8"]);
    for (const lit of ["#fff", "#1d1d1f", " #ABCDEF ", "rgb(0, 0, 0)", "hsla(0, 0%, 0%, 1)"]) { expect(says({ type: "Text", text: lit }), lit).toEqual(["R8 $.root.text"]); expect(says(n("Text", {}, lit)), lit).toEqual(["R8 $.root.children[0]"]); }
  });

  it("R8: a prop with fixed values takes no color or size anywhere in it, in any unit or form; free text is refused only when it is one", () => {
    const COLORS = ["#fff", "#1d1d1f", "#1d1d1f80", "rgb(0 0 0)", "rgba(0, 0, 0, 1)", "hsl(0 0% 0%)", "hsla(0, 0%, 0%, 1)", "RGB(0 0 0)"];
    const SIZES = ["px", "rem", "em", "vh", "vw", "pt", "PX"].flatMap((u) => [`12${u}`, `1.5${u}`, `.5${u}`, `-4${u}`]);
    const fixed = (v: string) => errors(n("Button", { variant: v }, "Go")).map((e) => e.rule), free = (v: string) => errors(n("Button", { "aria-label": "x" }, n("Text", {}, v))).map((e) => e.rule);
    const label = (v: string) => errors(n("Image", { src: "a.png", alt: v })).map((e) => e.rule);
    for (const v of [...COLORS, ...SIZES, "oklch(0.5 0 0)", "oklab(0.5 0 0)", "lab(50% 0 0)", "lch(50% 0 0)", "color(srgb 1 0 0)", "primary #fff", "primary 12px", "a,1rem"]) expect(fixed(v), v).toEqual(["R2", "R8"]);
    for (const v of ["loud", "primary2", "a12px", "12 px", "12pxx", "rgb"]) expect(fixed(v), v).toEqual(["R2"]);
    // A prop that takes one of several kinds is as fixed as its fixed kind.
    expect(errors(n("Field.Root", {}, n("Field.Error", { match: "12px" }, "x"))).filter((e) => e.path.endsWith("match")).map((e) => e.rule)).toEqual(["R2", "R8"]);
    for (const v of [...COLORS, ...SIZES, " #fff "]) expect(label(v), v).toEqual(["R8"]);
    for (const v of ["A 12px gap", "The #fff page", "12", "12 px"]) { expect(label(v), v).toEqual([]); expect(free(v), v).toEqual([]); }
    for (const v of COLORS) expect(free(v), v).toEqual(["R8"]);
  });

  it("R12: an address that something later could decode into another one is refused, whichever way it is written", () => {
    const src = (v: string) => errors(n("Image", { src: v, alt: "a" })).map((e) => e.rule), href = (v: string) => errors(n("NavList.Root", {}, n("NavList.Item", { href: v }, "Go"))).filter((e) => e.path.endsWith("href")).map((e) => e.rule);
    for (const e of ["&colon;", "&tab;", "&newline;", "&sol;", "&bsol;", "&#58;", "&#x3a;", "&#X3A;", "&COLON;"]) { expect(src(`a${e}b`), e).toEqual(["R12"]); expect(href(`a${e}b`), e).toEqual(["R12"]); }
    for (const v of ["", " ", "\t\n", "//a.example", "\\\\a.example", "/\\a.example", "\\/a.example", " //a.example", "\u0000//a.example", "/\t/a.example", "java\nscript:x", "JAVASCRIPT:x", "data:image/png,x", "http://a.example", "https:a", "%2F%2Fa.example", "javascript%3Ax"]) { expect(src(v), JSON.stringify(v)).toEqual(["R12"]); expect(href(v), JSON.stringify(v)).toEqual(["R12"]); }
    for (const v of ["https://", "https:///a", "https://a@b.example", "https://a\\b", "https://a.example/a\\b", "https://a b/", "ftp://a.example", "mailto:a@b.example"]) expect(href(v), v).toEqual(["R12"]);
    for (const v of ["https://a.example", "HTTPS://a.example/b?c=d#e", "/orders/12", "#top", "?q=1", "a.html", "../a", "a%20b", "50%", "a&amp;b", " /orders/12 "]) expect(href(v), v).toEqual([]);
    expect(src("https://a.example/a.png")).toEqual(["R12"]);
    expect([src("a".repeat(2048)), src("a".repeat(2049))]).toEqual([[], ["R12"]]);
  });

  it("R4, R9: any ancestor counts, not the nearest alone, and a string at the last level is text, not one level more", () => {
    expect(says(n("Tabs.Root", {}, n("Tabs.List", {}, n("Stack", {}, n("Stack", {}, n("Tabs.Tab", { value: "a" }, "A")))), n("Tabs.Panel", { value: "a" }, "A")))).toEqual([]);
    expect(says(n("Tabs.Tab", { value: "a" }, "A"))).toEqual(["R4 $.root.type"]);
    let deep: unknown = "text";
    for (let i = 0; i < 32; i++) deep = n("Stack", {}, deep);
    expect(says(deep)).toEqual([]);
    expect(says(n("Stack", {}, deep))).toHaveLength(1);
  });

  it("R2, R5: chart data is rows, sparkline data is numbers, and an accessor needs rows to read", () => {
    const chart = (type: string, props: Node) => errors(n(type, { summary: "Up", ...props })).map((e) => `${e.rule} ${e.path.split(".").pop()}`);
    for (const type of ["LineChart", "BarChart"]) {
      const rows = [{ d: "a", v: 2 }];
      expect(chart(type, { data: rows, x: "d", y: "v" }), type).toEqual([]);
      expect(chart(type, { data: [1], x: "d", y: "v" }), type).toEqual(["R2 data", "R5 x", "R5 y"]);
      expect(chart(type, { data: "rows", x: "d", y: "v" }), type).toEqual(["R2 data"]);
      expect(chart(type, { data: [], x: "d", y: "v" }), type).toEqual([]);
      for (const x of [["d"], { d: 1 }, 1, null]) expect(chart(type, { data: rows, x, y: "v" }), JSON.stringify(x)).toEqual(["R5 x"]);
      expect(chart(type, { data: rows, x: "toString", y: "v" }), type).toEqual(["R5 x"]);
    }
    expect(errors(n("Tooltip.Root", { delay: "1" })).map((e) => e.rule)).toContain("R2");
    // Plain data is an object or a list; a node prop is words or a number.
    for (const [v, bad] of [[[0, 10], []], [{ a: 1 }, []], ["0,10", ["R2 yDomain"]], [3, ["R2 yDomain"]], [null, ["R2 yDomain"]]] as const) expect(chart("LineChart", { data: [{ d: "a", v: 2 }], x: "d", y: "v", yDomain: v }), JSON.stringify(v)).toEqual(bad);
    for (const [v, bad] of [["a", []], [3, []], [true, ["R2"]], [["a"], ["R2"]]] as const) expect(errors(n("Figure", { value: 1, label: v })).map((e) => e.rule), JSON.stringify(v)).toEqual(bad);
  });

  it("R3, R7, R11: only the thing each names counts: the required part's own content, a Button, a Figure's change", () => {
    expect(errors(n("Image", { src: "a.png" }, "A caption")).map((e) => e.rule)).toEqual(["R3"]);
    expect(says({ type: "Chip", children: [] })).toEqual(["R3 $.root.props"]);
    expect(errors(n("Dialog.Root", {}, n("Dialog.Trigger", { variant: "primary" }, "Open"), n("Dialog.Popup", {}, n("Dialog.Title", {}, "Ship"), n("Dialog.Trigger", { variant: "primary" }, "Again")))).map((e) => e.rule)).not.toContain("R7");
    // A required part of another component, or a string or a broken node among the children, is not the part.
    const select = (popup: Node) => errors(n("Select.Root", {}, n("Select.Trigger", {}, "Open"), popup)).filter((e) => e.rule === "R3").map((e) => e.path);
    expect(select(n("Select.Popup", {}, "One", 7, { type: 7 }, n("Menu.Item", {}, "One")))).toContain("$.root");
    expect(select(n("Select.Popup", {}, "One", n("Stack", {}, n("Select.Item", { value: "1" }, "One"))))).toEqual([]);
    const change = (props: Node) => errors(n("Figure", { value: 1, ...props })).map((e) => e.rule);
    for (const c of [5, -5, 0.042, 0]) expect(change({ change: c }), String(c)).toEqual([]);
    for (const c of [5.01, -5.01, 81]) expect(change({ change: c }), String(c)).toEqual(["R11"]);
    expect(change({ change: 81, changeAs: "number" })).toEqual([]);
    expect(change({ change: 81, changeAs: "number", changeFormat: { style: "percent" } })).toEqual(["R11"]);
    expect(change({ change: 81, changeFormat: { style: "decimal" } })).toEqual([]);
    expect(change({ change: "81" })).not.toContain("R11");
    expect(change({ value: 81 })).toEqual([]);
  });

  it("an unknown type is answered with the names near it, parts included, and none when nothing is near", () => {
    const near = (type: string) => /close matches: ([^;]*);/.exec(checkTree({ brand: "orrery", root: { type } }, catalog).errors[0].message)?.[1].split(", ") ?? [];
    expect(near("Buton")[0]).toBe("Button");
    expect(near("button")).toContain("Button");
    expect(near("Dialgo.Title")).toContain("Dialog.Title");
    expect(near("Tabz.Panel")).toContain("Tabs.Panel");
    expect(near("Tab").length).toBeLessThanOrEqual(4);
    expect(near("Zzzzzzzzzz")).toEqual([]);
    for (const type of [7, null, undefined, {}]) expect(checkTree({ brand: "orrery", root: { type } }, catalog).errors.map((e: { rule: string }) => e.rule), String(type)).toEqual(["R1"]);
    // The bare list of components reads the same as the whole catalog file.
    expect(checkTree({ brand: "orrery", root: { type: "Stack" } }, catalog.components).ok).toBe(true);
  });

  it("the command exits 0 only for a valid tree, and prints one JSON error a line", () => {
    const cli = (f: string) => spawnSync(process.execPath, [fileURLToPath(new URL("./check.mjs", import.meta.url)), f], { encoding: "utf8" });
    const at = (f: string) => fileURLToPath(new URL(f, dir));
    expect(cli(at("valid-answer.json"))).toMatchObject({ status: 0, stdout: "" });
    const bad = cli(at("invalid-r2-bad-enum.json"));
    expect(bad.status).toBe(1);
    expect(bad.stdout.trim().split("\n").map((l) => JSON.parse(l).rule)).toEqual(["R2"]);
    expect(cli(fileURLToPath(import.meta.url)).status).toBe(1);
    expect(spawnSync(process.execPath, [fileURLToPath(new URL("./check.mjs", import.meta.url))], { encoding: "utf8" })).toMatchObject({ status: 2, stdout: "" });
  });
});
