import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs modules with no types
import { checkTree } from "../check.mjs";
// @ts-expect-error plain .mjs module with no types
import { runPrompt, extractJson, summarise, treeStats } from "./loop.mjs";
// @ts-expect-error plain .mjs module with no types
import { buildSystem } from "./system.mjs";

const catalog = JSON.parse(readFileSync(new URL("../../kit/catalog.json", import.meta.url), "utf8"));
const good = JSON.parse(readFileSync(new URL("../examples/valid-summary.json", import.meta.url), "utf8"));
const example = JSON.parse(readFileSync(new URL("./example.json", import.meta.url), "utf8"));
const bad = JSON.parse(readFileSync(new URL("../examples/invalid-r1-unknown-type.json", import.meta.url), "utf8"));
const prompt = { id: "p", prompt: "Show it.", data: { n: 1 } };

type Call = { system: string; user: string };
// A stub model: replies in order, then repeats its last reply. No CLI is ever called.
const stub = (replies: string[]) => {
  const calls: Call[] = [];
  const callModel = async (c: Call) => {
    calls.push(c);
    return { text: replies[Math.min(calls.length - 1, replies.length - 1)] };
  };
  return { calls, callModel };
};
const run = (replies: string[]) => {
  const m = stub(replies);
  return runPrompt(prompt, { callModel: m.callModel, checkTree, catalog, system: "sys" }).then((r: any) => ({ r, calls: m.calls }));
};

describe("gen/loop", () => {
  it("valid first time: one call, no repair", async () => {
    const { r, calls } = await run([JSON.stringify(good)]);
    expect(calls).toHaveLength(1);
    expect(r).toMatchObject({ attempts: 1, validFirstTime: true, validAfterRepair: false, valid: true });
    expect(r.tree).toEqual(good);
  });

  it("invalid then repaired: the repair call carries the previous tree and the errors", async () => {
    const { r, calls } = await run([JSON.stringify(bad), JSON.stringify(good)]);
    expect(calls).toHaveLength(2);
    expect(calls[1].user).toContain(JSON.stringify(bad));
    expect(calls[1].user).toContain("[R1]");
    expect(calls[1].user).toContain("$.root");
    expect(r).toMatchObject({ attempts: 2, validFirstTime: false, validAfterRepair: true, valid: true });
    expect(r.rulesPerAttempt).toEqual([["R1"], []]);
  });

  it("never repaired: stops after two repair rounds", async () => {
    const { r, calls } = await run([JSON.stringify(bad)]);
    expect(calls).toHaveLength(3);
    expect(r).toMatchObject({ attempts: 3, validFirstTime: false, validAfterRepair: false, valid: false, tree: null });
    expect(r.rulesPerAttempt).toEqual([["R1"], ["R1"], ["R1"]]);
  });

  it("non-JSON output is a parse failure, then repaired", async () => {
    const { r, calls } = await run(["Sure! Here is your screen.", JSON.stringify(good)]);
    expect(r.rulesPerAttempt).toEqual([["parse"], []]);
    expect(calls[1].user).toContain("not a single JSON object");
    expect(r.validAfterRepair).toBe(true);
  });

  it("fenced JSON is accepted", async () => {
    const { r } = await run(["```json\n" + JSON.stringify(good, null, 2) + "\n```"]);
    expect(r).toMatchObject({ attempts: 1, validFirstTime: true });
  });

  it("JSON with prose around it, or an array, is not accepted", () => {
    expect(extractJson("Here:\n" + JSON.stringify(good)).error).toBeTruthy();
    expect(extractJson("[1,2]").error).toBeTruthy();
    expect(extractJson(JSON.stringify(good)).tree).toEqual(good);
  });

  it("a call that throws once is retried and the prompt is scored normally", async () => {
    let n = 0;
    const callModel = async () => {
      if (n++ === 0) throw new Error("boom");
      return { text: JSON.stringify(good) };
    };
    const r = await runPrompt(prompt, { callModel, checkTree, catalog, system: "sys" });
    expect(r).toMatchObject({ infra: false, validFirstTime: true, valid: true, attempts: 1, calls: 2 });
  });

  it("a call that fails twice is infra, not never valid", async () => {
    const r = await runPrompt(prompt, { callModel: async () => { throw new Error("boom"); }, checkTree, catalog, system: "sys" });
    expect(r).toMatchObject({ infra: true, infraError: "boom", valid: false, validFirstTime: false, validAfterRepair: false, calls: 2, attempts: 0 });
  });

  it("a call that fails on attempt 2 (both tries) makes the prompt infra, even after a bad first tree", async () => {
    let n = 0;
    const callModel = async () => {
      if (n++ === 0) return { text: JSON.stringify(bad) };
      throw new Error("down");
    };
    const r = await runPrompt(prompt, { callModel, checkTree, catalog, system: "sys" });
    expect(r).toMatchObject({ infra: true, valid: false, validFirstTime: false, attempts: 1, calls: 3 });
  });

  it("summarise counts the three outcomes", async () => {
    const rs = [(await run([JSON.stringify(good)])).r, (await run([JSON.stringify(bad), JSON.stringify(good)])).r, (await run([JSON.stringify(bad)])).r];
    expect(summarise(rs)).toMatchObject({ prompts: 1, samples: 3, scored: 3, infra: 0, validFirstTime: 1, validAfterRepair: 1, neverValid: 1, modelCalls: 6 });
  });

  it("summarise keeps infra out of the rates and reports per-prompt k/N", async () => {
    const ok = (await run([JSON.stringify(good)])).r;
    const fixed = (await run([JSON.stringify(bad), JSON.stringify(good)])).r;
    const infra = await runPrompt(prompt, { callModel: async () => { throw new Error("x"); }, checkTree, catalog, system: "sys" });
    const rs = [{ ...ok, id: "a", kind: "k1" }, { ...fixed, id: "a", kind: "k1" }, { ...ok, id: "b", kind: "k2" }, { ...infra, id: "b", kind: "k2" }, { ...infra, id: "c", kind: "k2" }];
    const s = summarise(rs);
    expect(s).toMatchObject({ prompts: 3, samples: 5, scored: 3, infra: 2, validFirstTime: 2, validAfterRepair: 1, neverValid: 0, validFirstTimeRate: 66.7 });
    expect(s.perPrompt).toEqual([
      { id: "a", kind: "k1", samples: 2, scored: 2, infra: 0, firstTime: 1, finalValid: 2 },
      { id: "b", kind: "k2", samples: 2, scored: 1, infra: 1, firstTime: 1, finalValid: 1 },
      { id: "c", kind: "k2", samples: 1, scored: 0, infra: 1, firstTime: 0, finalValid: 0 },
    ]);
    expect(s.promptsFirstTime).toEqual({ all: 1, some: 1, none: 0 });
    expect(s.byKind.k2).toMatchObject({ scored: 1, infra: 2, validFirstTime: 1 });
  });
});

describe("gen/loop/treeStats", () => {
  it("counts nodes, depth and types", () => {
    const s = treeStats(example);
    expect(s).toMatchObject({ nodes: 7, depth: 5, distinctTypes: 6, trivial: false });
    expect(s.types).toMatchObject({ Message: 1, "Card.Root": 1, Text: 2, Button: 1 });
  });
  it("flags a tree of only strings under one Stack, and a tiny tree", () => {
    expect(treeStats({ root: { type: "Stack", children: ["a", "b", "c"] } }).trivial).toBe(true);
    expect(treeStats({ root: { type: "Text", text: "hi" } }).trivial).toBe(true);
    expect(treeStats({ root: { type: "Stack", children: [{ type: "Text", text: "a" }, { type: "Text", text: "b" }] } }).trivial).toBe(false);
  });
});

describe("gen/loop/system", () => {
  const system: string = buildSystem(catalog, example);
  it("lists every catalog component and part from the catalog", () => {
    for (const [name, e] of Object.entries<any>(catalog.components)) {
      expect(system).toContain(name);
      for (const [p, spec] of Object.entries<any>(e.parts ?? {})) if (!spec.description?.startsWith("Not a component")) expect(system).toContain(`${name}.${p}`);
    }
  });
  it("the shared example is a valid tree and is in the prompt; with no example the section is absent", () => {
    expect(checkTree(example, catalog).errors).toEqual([]);
    expect(system).toContain(JSON.stringify(example));
    expect(buildSystem(catalog, null)).not.toContain("EXAMPLE");
  });
  it("states the eleven rules and the output contract", () => {
    for (let i = 1; i <= 11; i++) expect(system).toContain(`${i}. `);
    expect(system).toContain('changeAs: "number"');
    expect(system).toContain("one JSON object and nothing else");
  });
});
