import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs module with no types
import { checkTree } from "./check.mjs";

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
});
