import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs modules with no types
import { checkTree } from "../check.mjs";
// @ts-expect-error plain .mjs module with no types
import { runPrompt, extractJson, summarise } from "./loop.mjs";
// @ts-expect-error plain .mjs module with no types
import { buildSystem } from "./system.mjs";

const catalog = JSON.parse(readFileSync(new URL("../../kit/catalog.json", import.meta.url), "utf8"));
const good = JSON.parse(readFileSync(new URL("../examples/valid-summary.json", import.meta.url), "utf8"));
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

  it("a model call that throws ends the prompt as never valid", async () => {
    const r = await runPrompt(prompt, { callModel: async () => { throw new Error("boom"); }, checkTree, catalog, system: "sys" });
    expect(r).toMatchObject({ attempts: 1, valid: false });
    expect(r.rulesPerAttempt).toEqual([["call"]]);
  });

  it("summarise counts the three outcomes", async () => {
    const rs = [(await run([JSON.stringify(good)])).r, (await run([JSON.stringify(bad), JSON.stringify(good)])).r, (await run([JSON.stringify(bad)])).r];
    expect(summarise(rs)).toMatchObject({ prompts: 3, validFirstTime: 1, validAfterRepair: 1, neverValid: 1, modelCalls: 6 });
  });
});

describe("gen/loop/system", () => {
  const system: string = buildSystem(catalog, good);
  it("lists every catalog component and part from the catalog", () => {
    for (const [name, e] of Object.entries<any>(catalog.components)) {
      expect(system).toContain(name);
      for (const [p, spec] of Object.entries<any>(e.parts ?? {})) if (!spec.description?.startsWith("Not a component")) expect(system).toContain(`${name}.${p}`);
    }
  });
  it("states the ten rules and the output contract", () => {
    for (let i = 1; i <= 10; i++) expect(system).toContain(`${i}. `);
    expect(system).toContain("one JSON object and nothing else");
  });
});
