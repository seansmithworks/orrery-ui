// The two routes in scripts/add-kit/chat.md, run as written: route A on the real `ai` package with a mock model, route B
// on a stand-in for Anthropic's SDK, which Orrery doesn't depend on. No model is called.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Chat as Conversation } from "@ai-sdk/react";
import * as ai from "ai";
import { MockLanguageModelV4, simulateReadableStream } from "ai/test";
import { transform } from "esbuild";
import { afterEach, expect, it, vi } from "vitest";

const md = fs.readFileSync(path.join(fileURLToPath(new URL("..", import.meta.url)), "scripts/add-kit/chat.md"), "utf8");
const block = (has: string) => [...md.matchAll(/```ts\n([^]*?)```/g)].map((m) => m[1]).find((code) => code.includes(has))!;
afterEach(() => vi.restoreAllMocks());

/** A route's POST, with these standing where its imports are. */
async function load(code: string, modules: Record<string, unknown>) {
  const { code: js } = await transform(code, { loader: "ts", format: "cjs" });
  const module = { exports: {} as { POST: (request: Request) => Promise<Response> } };
  new Function("require", "module", "exports", js)((name: string) => modules[name], module, module.exports);
  return module.exports.POST;
}
const asked = (messages: unknown, signal?: AbortSignal) =>
  new Request("http://app/api/chat", { method: "POST", body: JSON.stringify({ messages }), signal });

type Options = { abortSignal?: AbortSignal; maxOutputTokens?: number };
async function routeA(reason: ai.FinishReason, seen: Options[] = []) {
  const model = new MockLanguageModelV4({
    doStream: async (options) => {
      seen.push(options);
      return {
        stream: simulateReadableStream({
          chunks: [
            { type: "stream-start", warnings: [] },
            { type: "text-start", id: "1" },
            { type: "text-delta", id: "1", delta: "Half" },
            { type: "text-end", id: "1" },
            { type: "finish", finishReason: { unified: reason, raw: reason }, usage: { inputTokens: { total: 1 }, outputTokens: { total: 1 } } },
          ] as never,
        }),
      };
    },
  });
  return load(block("streamText("), { ai, "@ai-sdk/anthropic": { anthropic: () => model } });
}
const question = [{ id: "u", role: "user", parts: [{ type: "text", text: "Ask" }] }];

it.each(["stop", "tool-calls"] as const)("route A ends cleanly on %s", async (reason) => {
  const said = await (await (await routeA(reason))(asked(question))).text();
  expect(said).toContain("Half");
  expect(said).not.toContain('"type":"error"');
});

it.each(["length", "content-filter", "interrupted", "error", "other"] as const)("route A breaks off on %s, keeping the words", async (reason) => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const said = await (await (await routeA(reason))(asked(question))).text();
  expect(said).toContain("Half");
  expect(said).toContain('"type":"error"');
  expect(said).not.toContain('"type":"finish",');
});

type Body = { max_tokens: number; system?: string };
async function routeB(stop_reason: string | null, seen: { body?: Body; signal?: AbortSignal; aborted?: boolean } = {}) {
  class Anthropic {
    messages = {
      stream: (body: Body, options: { signal: AbortSignal }) => {
        Object.assign(seen, { body, signal: options.signal });
        return {
          async *[Symbol.asyncIterator]() {
            yield { type: "content_block_delta", delta: { type: "text_delta", text: "Half" } };
          },
          finalMessage: async () => ({ stop_reason }),
          abort: () => (seen.aborted = true),
        };
      },
    };
  }
  return load(block("new Anthropic("), { "@anthropic-ai/sdk": { default: Anthropic, __esModule: true } });
}
const plain = [{ role: "user", content: "Ask" }];

it("route B ends cleanly when the model finishes", async () => {
  expect(await (await (await routeB("end_turn"))(asked(plain))).text()).toBe("Half");
});

it.each(["max_tokens", "refusal", null])("route B breaks the connection when the model stops early: %s", async (reason) => {
  await expect((await (await routeB(reason))(asked(plain))).text()).rejects.toThrow("stopped early");
});

it("both routes stop the model when the person does", async () => {
  const gone = new AbortController();
  const a: Options[] = [];
  await (await (await routeA("stop", a))(asked(question, gone.signal))).text();
  const b: { signal?: AbortSignal; aborted?: boolean } = {};
  const reply = await (await routeB("end_turn", b))(asked(plain, gone.signal));
  await reply.body!.cancel();
  expect(b.aborted).toBe(true);
  gone.abort();
  expect(a[0].abortSignal?.aborted).toBe(true);
  expect(b.signal?.aborted).toBe(true);
});

it("both routes ask for the same longest reply, and take instructions", async () => {
  const a: Options[] = [];
  await (await (await routeA("stop", a))(asked(question))).text();
  const b: { body?: Body } = {};
  await (await (await routeB("end_turn", b))(asked(plain))).text();
  expect(a[0].maxOutputTokens).toBe(b.body!.max_tokens);
  expect(block("streamText(")).toContain("instructions:");
  expect(b.body!.system).toBeTruthy();
});

it("the sign-out code empties the AI SDK's chat, a reply mid-way and a failed one included", async () => {
  const { code: js } = await transform(block("emptyChat"), { loader: "ts", format: "cjs" });
  const module = { exports: {} as { emptyChat: (chat: unknown) => Promise<void> } };
  new Function("module", "exports", js)(module, module.exports);
  let fail = false;
  let signal: AbortSignal | undefined;
  const chat = new Conversation({
    transport: {
      sendMessages: async ({ abortSignal }) => {
        if (fail) throw new Error("no");
        signal = abortSignal;
        return new ReadableStream({
          start: (c) => abortSignal!.addEventListener("abort", () => c.error(new DOMException("aborted", "AbortError"))),
        });
      },
      reconnectToStream: async () => null,
    },
  });
  const settle = () => new Promise((done) => setTimeout(done, 20));
  void chat.sendMessage({ text: "Ada's secret" });
  await settle();
  await module.exports.emptyChat(chat);
  expect(signal!.aborted).toBe(true);
  expect([chat.messages, chat.status]).toEqual([[], "ready"]);
  fail = true;
  await chat.sendMessage({ text: "Ada again" });
  expect(chat.status).toBe("error");
  await module.exports.emptyChat(chat);
  expect([chat.messages, chat.status, chat.error]).toEqual([[], "ready", undefined]);
});
