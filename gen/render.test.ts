// @vitest-environment jsdom
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { parseAction, renderTree } from "./render";

// React's act() needs this flag outside a test renderer.
(
  globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// A path, not a URL: jsdom replaces the global URL, and node:fs refuses its URLs.
const dir = join(import.meta.dirname, "examples");
const load = (f: string) => JSON.parse(readFileSync(join(dir, f), "utf8"));
const files = readdirSync(dir).filter((f) => f.endsWith(".json"));

const EXPECT: Record<string, string[]> = {
  "valid-answer.json": [
    "Which regions grew last quarter?",
    "EMEA grew fastest",
    "EMEA revenue",
    "Fastest growing",
    "Show APAC by country",
  ],
  "valid-signups.json": ["Weekly signups", "Invite sent", "Retry sync"],
  "valid-summary.json": [
    "Quarter summary",
    "New accounts",
    "Top region",
    "Break down by region",
  ],
  "valid-table-card.json": ["Region", "Americas", "Copy table"],
};

describe("gen/render: valid trees", () => {
  for (const f of files.filter((f) => f.startsWith("valid-"))) {
    it(`${f} renders`, () => {
      const r = renderTree(load(f));
      expect(r.errors).toEqual([]);
      expect(r.ok).toBe(true);
      const html = renderToString(r.element as ReactNode);
      for (const text of EXPECT[f] ?? []) expect(html).toContain(text);
    });
  }
});

describe("gen/render: refuses", () => {
  for (const f of files.filter((f) => f.startsWith("invalid-"))) {
    it(`${f}`, () => {
      const r = renderTree(load(f));
      expect(r.ok).toBe(false);
      expect(r.element).toBeNull();
      const rule = /^invalid-(r\d+)/.exec(f)![1].toUpperCase();
      expect(r.errors.map((e) => e.rule)).toContain(rule);
    });
  }

  it.each([[1500, "R9"], [5000, "R10"]])("refuses a %i-deep tree with %s without throwing", (depth, rule) => {
    let node: unknown = { type: "Stack" };
    for (let i = 0; i < depth; i++) node = { type: "Stack", children: [node] };
    const out = renderTree({ brand: "orrery", root: node });
    expect(out.ok).toBe(false);
    expect(out.element).toBeNull();
    expect(out.errors.map((e) => e.rule)).toEqual([rule]);
  });

  it("refuses 200000 siblings with R10 without throwing", () => {
    const out = renderTree({ brand: "orrery", root: { type: "Stack", children: Array(200000).fill("s") } });
    expect(out.ok).toBe(false);
    expect(out.element).toBeNull();
    expect(out.errors.map((e) => e.rule)).toEqual(["R10"]);
  });


  it("refuses hostile prop keys on a Button", () => {
    const keys = ["__proto__", "constructor", "dangerouslySetInnerHTML", "ref", "key", "onClick", "style", "className"];
    for (const k of keys) {
      const props = JSON.parse(`{${JSON.stringify(k)}: "x"}`);
      const r = renderTree({ brand: "orrery", root: { type: "Button", text: "Go", props } });
      expect(r.ok, k).toBe(false);
      expect(r.element, k).toBeNull();
    }
  });

  it("refuses inherited type names", () => {
    for (const type of ["toString", "constructor", "__proto__"]) {
      const r = renderTree({ brand: "orrery", root: { type, text: "x" } });
      expect(r.ok).toBe(false);
      expect(r.element).toBeNull();
    }
  });

  it("refuses a catalog entry that is not a component", () => {
    const r = renderTree({
      brand: "orrery",
      root: { type: "Menu.createController" },
    });
    expect(r.ok).toBe(false);
    expect(r.element).toBeNull();
    expect(r.errors[0].message).toContain("not a component");
  });
});

describe("gen/render: actions", () => {
  it("parses verb and arg", () => {
    expect(parseAction("send:Break down by region")).toEqual({
      verb: "send",
      arg: "Break down by region",
    });
    expect(parseAction("copy:a:b")).toEqual({ verb: "copy", arg: "a:b" });
    expect(parseAction("retry")).toEqual({ verb: "retry", arg: "" });
  });

  it("a click calls onAction with the parsed verb and arg", () => {
    const onAction = vi.fn();
    const r = renderTree(load("valid-answer.json"), { onAction });
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    act(() => root.render(r.element as ReactNode));
    const button = [...host.querySelectorAll("button")].find(
      (b) => b.textContent === "Show APAC by country",
    );
    expect(button).toBeTruthy();
    act(() => button!.click());
    expect(onAction).toHaveBeenCalledWith({
      verb: "send",
      arg: "Show APAC by country",
    });
    act(() => root.unmount());
    host.remove();
  });
});
