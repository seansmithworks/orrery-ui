import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { standIn } from "./standIn";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

type Turns = Parameters<typeof standIn>[0];
const ask = (count: number): Turns =>
  Array.from({ length: count }, (_, i) => ({ role: "user" as const, text: `question ${i}` }));

async function run(turns: Turns) {
  const pieces: string[] = [];
  const started = Date.now();
  let first = 0;
  const done = (async () => {
    for await (const piece of standIn(turns, { signal: new AbortController().signal })) {
      first ||= Date.now() - started;
      pieces.push(piece);
    }
  })();
  await vi.runAllTimersAsync();
  await done;
  return { pieces, text: pieces.join(""), first, took: Date.now() - started };
}

it("needs no network and no key", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  await run(ask(1));
  expect(fetch).not.toHaveBeenCalled();
});

it("gives the same reply for the same input", async () => {
  expect((await run(ask(2))).text).toBe((await run(ask(2))).text);
});

it("shows a list, a long answer and a short one, each saying it is a sample", async () => {
  const [list, long, short] = [await run(ask(1)), await run(ask(2)), await run(ask(3))];
  for (const { text } of [list, long, short]) expect(text).toContain("sample reply");
  expect(list.text).toMatch(/^- /m);
  expect(long.text).toMatch(/^## /m);
  expect(long.text).toContain("```");
  expect(long.text).toMatch(/^\| --- /m);
  expect(short.text.length).toBeLessThan(200);
});

it("arrives at a readable pace", async () => {
  const long = await run(ask(2));
  expect(long.first).toBeGreaterThanOrEqual(300);
  expect(long.pieces.length).toBeGreaterThan(50);
  expect(long.took).toBeGreaterThan(3000);
  expect(long.took).toBeLessThan(15_000);
});

it("stops when its signal aborts", async () => {
  const controller = new AbortController();
  const pieces: string[] = [];
  const done = (async () => {
    for await (const piece of standIn(ask(2), { signal: controller.signal })) {
      pieces.push(piece);
      if (pieces.length === 3) controller.abort();
    }
  })();
  const failed = expect(done).rejects.toThrow(/abort/i);
  await vi.runAllTimersAsync();
  await failed;
  expect(pieces).toHaveLength(3);
});
