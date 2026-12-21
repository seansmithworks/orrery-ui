import { readFileSync, readdirSync } from "node:fs";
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
    for (const v of ["12px", "1.5rem", ".5em", "pad -4px", "0.25vh"]) expect(size(v)).toEqual(["R8"]);
    for (const v of ["12", "1.5", "v1.5px", "px", "a-4px"]) expect(size(v)).toEqual([]);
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
  it("refuses a changeAs outside the enum, and non-finite numbers", () => {
    expect(
      rules(checkTree(fig({ change: 0.1, changeAs: "absolute" }), catalog)),
    ).toEqual(["R2"]);
    for (const v of [NaN, Infinity])
      expect(rules(checkTree(fig({ value: v }), catalog))).toEqual(["R2"]);
  });
});
