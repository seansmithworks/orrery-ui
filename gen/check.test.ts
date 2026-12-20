import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs module with no types
import { checkTree, MAX_DEPTH } from "./check.mjs";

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
    const rule = /^invalid-(r\d)/.exec(f)![1].toUpperCase();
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

  it("returns errors for a 2000-deep tree without throwing", () => {
    let node: unknown = { type: "Stack" };
    for (let i = 0; i < 2000; i++) node = { type: "Stack", children: [node, { type: "Nope" }] };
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

  it("returns R9 for a 20000-deep tree without throwing", () => {
    expect(rules(checkTree(nest(20000), catalog))).toEqual(["R9"]);
  });
});
