// The route in textStream.ts's comment, against the real `ai` package and a model that fails partway. No model is called.
import { createTextStreamResponse, streamText, toTextStream, type TextStreamPart, type ToolSet } from "ai";
import { MockLanguageModelV4, simulateReadableStream } from "ai/test";
import { afterEach, expect, it, vi } from "vitest";
import { textStream } from "./textStream";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

type Chunks = Parameters<typeof simulateReadableStream>[0]["chunks"];
const model = (...end: Chunks) =>
  new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: "stream-start", warnings: [] },
          { type: "text-start", id: "1" },
          { type: "text-delta", id: "1", delta: "The first half" },
          ...end,
        ] as never,
      }),
    }),
  });

/** The route, as the comment has it. */
function route({ stream }: ReturnType<typeof streamText>) {
  const text = stream.pipeThrough(
    new TransformStream<TextStreamPart<ToolSet>, string>({
      transform(part, controller) {
        if (part.type === "error" || part.type === "abort") controller.error(new Error("the reply broke off"));
        else if (part.type === "text-delta") controller.enqueue(part.text);
      },
    }),
  );
  return createTextStreamResponse({ stream: text });
}

async function read(response: Response) {
  vi.stubGlobal("fetch", async () => response);
  let got = "";
  let failed = false;
  try {
    for await (const piece of textStream("/api/chat")([], { signal: new AbortController().signal })) got += piece;
  } catch {
    failed = true;
  }
  return { got, failed };
}

const failing = () => model({ type: "error", error: new Error("overloaded") } as never);

it("the SDK's own text answers end cleanly when the model fails, which is why the comment has its own route", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const half = { got: "The first half", failed: false };
  expect(await read(streamText({ model: failing(), prompt: "x" }).toTextStreamResponse())).toEqual(half);
  const { stream } = streamText({ model: failing(), prompt: "x" });
  expect(await read(createTextStreamResponse({ stream: toTextStream({ stream }) }))).toEqual(half);
});

it("breaks the answer when the model fails partway", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  expect(await read(route(streamText({ model: failing(), prompt: "x" })))).toEqual({ got: "The first half", failed: true });
});

it("ends cleanly when the model finishes", async () => {
  const done = model({ type: "text-end", id: "1" } as never, {
    type: "finish",
    finishReason: { unified: "stop", raw: "stop" },
    usage: { inputTokens: { total: 1 }, outputTokens: { total: 1 } },
  } as never);
  expect(await read(route(streamText({ model: done, prompt: "x" })))).toEqual({ got: "The first half", failed: false });
});
