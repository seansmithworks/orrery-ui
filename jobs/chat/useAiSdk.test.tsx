// @vitest-environment jsdom
// What is only useAiSdk's: how useChat's messages become turns. The shared rules are in sources.test.tsx.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { FAILED, type AiSdkChat, type ChatSource } from "./source";
import { useAiSdk } from "./useAiSdk";
import { Chat as Screenful } from "./Chat";
import { Chat, useChat } from "@ai-sdk/react";
import { convertToModelMessages, DefaultChatTransport, jsonSchema, streamText, tool, type ChatTransport, type UIMessage, type UIMessageChunk } from "ai";
import { MockLanguageModelV4, simulateReadableStream } from "ai/test";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has no layout: an observer that never fires is enough for what is read here.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  root = createRoot(host);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
});

type Part = (part: { type: string }) => string | null;
const fake = (over: Partial<AiSdkChat> = {}): AiSdkChat => ({
  messages: [],
  status: "ready",
  sendMessage: vi.fn(),
  stop: vi.fn(),
  regenerate: vi.fn(),
  setMessages: vi.fn(),
  clearError: vi.fn(),
  ...over,
});
let source: ChatSource;
function Screen({ chat, part }: { chat: AiSdkChat; part?: Part }) {
  source = useAiSdk(chat, { part });
  return null;
}
const draw = (chat: AiSdkChat, part?: Part) => act(() => root.render(<Screen chat={chat} part={part} />));
const user = { id: "u", role: "user" as const, parts: [{ type: "text", text: "Ask" }] };
const rich = {
  id: "r",
  role: "assistant" as const,
  parts: [
    { type: "reasoning", text: "hmm" },
    { type: "text", text: "**Before**" },
    { type: "tool-search" },
    { type: "file" },
    { type: "text", text: "After" },
  ],
};
const system = { id: "s", role: "system" as const, parts: [{ type: "text", text: "Be kind" }] };

it("shows no system message, and draws only text unless part says otherwise", () => {
  draw(fake({ messages: [system, user, rich] }));
  expect(source.turns.map((t) => [t.id, t.role, t.text])).toEqual([
    ["u", "user", "Ask"],
    ["r", "assistant", "**Before**\n\nAfter"],
  ]);
  expect(source.turns[1].body).toBeUndefined();
  draw(fake({ messages: [system, user, rich] }), () => null);
  expect(source.turns[1].body).toBeUndefined();
});

it("draws what part returns in its place among the words", () => {
  draw(fake({ messages: [user, rich] }), (p) => (p.type === "tool-search" ? "SEARCHED" : null));
  const html = renderToStaticMarkup(<>{source.turns[1].body}</>);
  expect(html).toContain("<strong>Before</strong>");
  expect(html.indexOf("Before")).toBeLessThan(html.indexOf("SEARCHED"));
  expect(html.indexOf("SEARCHED")).toBeLessThan(html.indexOf("After"));
  expect(html).not.toContain("hmm");
});

it("never shows the raw error, and logs it", () => {
  const error = new Error("401 bad key sk-raw");
  draw(fake({ messages: [user], status: "error", error }));
  expect(source.error).toBe(FAILED);
  expect(source.status).toBe("failed");
  expect(console.error).toHaveBeenCalledWith(error);
  expect(source.turns.at(-1)).toMatchObject({ role: "assistant", text: "", end: "failed" });
});

it("forgets a stop when the chat is asked again from outside", () => {
  const half = { id: "h", role: "assistant" as const, parts: [{ type: "text", text: "Half" }] };
  draw(fake({ messages: [user, half], status: "streaming" }));
  act(() => source.stop());
  draw(fake({ messages: [user, half] }));
  expect(source.turns[1].end).toBe("stopped");
  draw(fake({ messages: [user], status: "submitted" }));
  draw(fake({ messages: [user, { ...half, id: "h2" }] }));
  expect(source.turns[1].end).toBeUndefined();
});

it("a saved conversation is not marked", () => {
  // Its own message object: `user` has been streamed a reply by the tests above.
  draw(fake({ messages: [{ ...user }] }));
  expect(source.status).toBe("ready");
  expect(source.turns).toHaveLength(1);
});

/** A real chat with no model behind it, fed by hand. */
function sharedChat() {
  const requests: { sent: UIMessage[]; signal: AbortSignal; push(...chunks: UIMessageChunk[]): void; end(): void; fail(): void }[] = [];
  const transport: ChatTransport<UIMessage> = {
    async sendMessages({ messages, abortSignal }) {
      let controller!: ReadableStreamDefaultController<UIMessageChunk>;
      let open = true;
      const stream = new ReadableStream<UIMessageChunk>({ start: (c) => void (controller = c) });
      abortSignal!.addEventListener("abort", () => {
        if (open) controller.error(new DOMException("aborted", "AbortError"));
        open = false;
      });
      requests.push({
        sent: structuredClone(messages),
        signal: abortSignal!,
        fail: () => {
          if (open) controller.error(new Error("overloaded"));
          open = false;
        },
        push: (...chunks) => chunks.forEach((chunk) => open && controller.enqueue(chunk)),
        end: () => {
          if (open) controller.close();
          open = false;
        },
      });
      return stream;
    },
    reconnectToStream: async () => null,
  };
  return { chat: new Chat({ transport }), requests };
}
const settle = () => act(() => new Promise<void>((done) => setTimeout(done, 40)));
const step = async (action: () => void) => {
  await act(async () => action());
  await settle();
};
const said = (words: string): UIMessageChunk[] => [
  { type: "start" },
  { type: "text-start", id: "t" },
  { type: "text-delta", id: "t", delta: words },
];
const toolCall: UIMessageChunk[] = [
  { type: "tool-input-available", toolCallId: "1", toolName: "weather", input: {} },
  { type: "tool-output-available", toolCallId: "1", output: 3 },
];
function View({ chat, part }: { chat: Chat<UIMessage>; part?: Part }) {
  source = useAiSdk(useChat({ chat }), { part });
  return null;
}
const show = () => source.turns.map((t) => (t.end ? [t.role, t.text, t.end] : [t.role, t.text]));
const view = (chat: Chat<UIMessage>, key: string, part?: Part) => step(() => root.render(<View key={key} chat={chat} part={part} />));

it("leaves a chat the app owns running when the screen closes", async () => {
  const { chat, requests } = sharedChat();
  await view(chat, "a");
  await step(() => source.send("one"));
  await step(() => requests[0].push(...said("Half")));
  await step(() => root.render(null));
  expect(requests[0].signal.aborted).toBe(false);
  await view(chat, "b");
  await step(() => requests[0].push({ type: "text-delta", id: "t", delta: " and whole" }));
  expect(show()).toEqual([["user", "one"], ["assistant", "Half and whole"]]);
});

it("still reads stopped after the screen closes and opens again", async () => {
  const { chat, requests } = sharedChat();
  await view(chat, "a");
  await step(() => source.send("one"));
  await step(() => requests[0].push(...said("Half")));
  await step(() => source.stop());
  await step(() => source.send("two"));
  await step(() => source.stop());
  await step(() => root.render(null));
  await view(chat, "b");
  expect(show()).toEqual([
    ["user", "one"],
    ["assistant", "Half", "stopped"],
    ["user", "two"],
    ["assistant", "", "stopped"],
  ]);
});

it("does not call a reply that only used a tool a failure, and never runs it again", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const { chat, requests } = sharedChat();
  await view(chat, "a");
  await step(() => source.send("weather?"));
  await step(() => requests[0].push({ type: "start" }, ...toolCall, { type: "finish" }));
  await step(() => requests[0].end());
  expect(source.status).toBe("ready");
  expect(source.error).toBeUndefined();
  expect(show()).toEqual([["user", "weather?"]]);
  await step(() => source.retry());
  await view(chat, "b");
  expect(requests).toHaveLength(1);
  expect(warn).toHaveBeenCalledTimes(1);
  expect(String(warn.mock.calls[0])).toContain("tool-weather");
});

it("has no reply turn while only reasoning has arrived, and offers a retry if that is all", async () => {
  const { chat, requests } = sharedChat();
  await view(chat, "a");
  await step(() => source.send("think"));
  await step(() =>
    requests[0].push(
      { type: "start" },
      { type: "start-step" },
      { type: "reasoning-start", id: "r" },
      { type: "reasoning-delta", id: "r", delta: "hmm" },
    ),
  );
  expect(source.status).toBe("waiting");
  expect(show()).toEqual([["user", "think"]]);
  await step(() => requests[0].push({ type: "reasoning-end", id: "r" }, { type: "finish" }));
  await step(() => requests[0].end());
  expect(source.status).toBe("failed");
  expect(show()).toEqual([["user", "think"], ["assistant", "", "failed"]]);
});

const toolStarted: UIMessageChunk[] = [{ type: "tool-input-available", toolCallId: "1", toolName: "sendEmail", input: {} }];
const toolDone: UIMessageChunk[] = [...toolStarted, { type: "tool-output-available", toolCallId: "1", output: "sent" }];
const drawTool: Part = (p) => (p.type === "tool-sendEmail" ? "EMAIL" : null);

/** Every way a reply that used a tool can be left. */
const endings = {
  failed: (request: Awaited<ReturnType<typeof sharedChat>>["requests"][number]) => step(() => request.fail()),
  stopped: () => step(() => source.stop()),
  finished: async (request: Awaited<ReturnType<typeof sharedChat>>["requests"][number]) => {
    await step(() => request.push({ type: "finish" }));
    await step(() => request.end());
  },
};

it.each(["failed", "stopped", "finished"] as const)(
  "goes on from a tool's result after a %s reply, so the tool is not run again",
  async (ending) => {
    const { chat, requests } = sharedChat();
    await view(chat, "a", drawTool);
    await step(() => source.send("email them"));
    await step(() => requests[0].push({ type: "start" }, ...toolDone));
    await endings[ending](requests[0]);
    expect(source.canRetry).toBe(true);
    await step(() => source.retry());
    expect(requests).toHaveLength(2);
    expect(requests[1].sent.at(-1)!.parts).toContainEqual(
      expect.objectContaining({ type: "tool-sendEmail", state: "output-available", output: "sent" }),
    );
    await step(() => requests[1].push(...said("Done.")));
    expect(source.turns.map((t) => t.role)).toEqual(["user", "assistant"]);
    expect(source.turns[1].text).toBe("Done.");
    expect(source.turns[1].end).toBeUndefined();
  },
);

it.each(["failed", "stopped"] as const)(
  "offers no retry after a %s reply left a tool without a result",
  async (ending) => {
    const { chat, requests } = sharedChat();
    await view(chat, "a", drawTool);
    await step(() => source.send("email them"));
    await step(() => requests[0].push({ type: "start" }, ...toolStarted));
    await endings[ending](requests[0]);
    expect(source.canRetry).toBe(false);
    await step(() => source.retry());
    expect(requests).toHaveLength(1);
    expect(source.turns.at(-1)!.end).toBe(ending);
  },
);

it("fails a reply that ended empty while no screen was open", async () => {
  const { chat, requests } = sharedChat();
  await view(chat, "a");
  await step(() => source.send("one"));
  await step(() => root.render(null));
  await step(() => requests[0].push({ type: "start" }, { type: "finish" }));
  await step(() => requests[0].end());
  await view(chat, "b");
  expect(source.status).toBe("failed");
  expect(source.canRetry).toBe(true);
  expect(show()).toEqual([["user", "one"], ["assistant", "", "failed"]]);
});

const TRY_AGAIN = "The reply didn't arrive.";
const SEND_MORE = "The reply stopped early. Send a message to continue.";

// Asked again, the model would be sent a request that ends on these words, which current Claude models refuse.
it.each(["failed", "finished"] as const)("offers no retry when words follow a tool's result in a %s reply", async (ending) => {
  const { chat, requests } = sharedChat();
  await view(chat, "a", drawTool);
  await step(() => source.send("email them"));
  await step(() => requests[0].push({ type: "start" }, ...toolDone, ...said("The email was ").slice(1)));
  await endings[ending](requests[0]);
  expect(source.canRetry).toBe(false);
  await step(() => source.retry());
  expect(requests).toHaveLength(1);
  expect(source.error).toBe(ending === "failed" ? SEND_MORE : undefined);
});

it("says to send a message when a tool was left unfinished, and to try again when a retry can be offered", async () => {
  const { chat, requests } = sharedChat();
  await view(chat, "a", drawTool);
  await step(() => source.send("email them"));
  await step(() => requests[0].push({ type: "start" }, ...toolStarted));
  await step(() => requests[0].fail());
  expect(source.error).toBe(SEND_MORE);
  await step(() => source.send("hello?"));
  await step(() => requests[1].fail());
  expect(source.canRetry).toBe(true);
  expect(source.error).toBe(TRY_AGAIN);
});

it("takes a preliminary tool output for no result yet", async () => {
  const { chat, requests } = sharedChat();
  await view(chat, "a", drawTool);
  await step(() => source.send("email them"));
  await step(() =>
    requests[0].push({ type: "start" }, ...toolStarted, {
      type: "tool-output-available",
      toolCallId: "1",
      output: "sending",
      preliminary: true,
    }),
  );
  await step(() => requests[0].fail());
  expect(source.canRetry).toBe(false);
  await step(() => source.retry());
  expect(requests).toHaveLength(1);
});

it("goes on after two finished steps when the third fails with no words, running each tool once", async () => {
  const ran: string[] = [];
  const run = (name: string) =>
    tool({ inputSchema: jsonSchema({ type: "object", properties: {} }), execute: async () => (ran.push(name), "ok") });
  const tools = { sendEmail: run("sendEmail"), pay: run("pay") };
  const usage = { inputTokens: { total: 1 }, outputTokens: { total: 1 } };
  const finish = (unified: string) => ({ type: "finish", finishReason: { unified, raw: unified }, usage });
  const call = (id: string, toolName: string) => [{ type: "tool-call", toolCallId: id, toolName, input: "{}" }, finish("tool-calls")];
  const script = [
    call("1", "sendEmail"),
    call("2", "pay"),
    [{ type: "error", error: new Error("overloaded") }],
    [{ type: "text-start", id: "t" }, { type: "text-delta", id: "t", delta: "Both done." }, { type: "text-end", id: "t" }, finish("stop")],
  ];
  const model = new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({ chunks: [{ type: "stream-start", warnings: [] }, ...script.shift()!] as never }),
    }),
  });
  const transport: ChatTransport<UIMessage> = {
    async sendMessages({ messages, abortSignal }) {
      const result = streamText({
        model,
        tools,
        abortSignal,
        messages: await convertToModelMessages(messages, { tools }),
        stopWhen: ({ steps }) => steps.length >= 4,
        onError: () => {},
      });
      return result.toUIMessageStream({ originalMessages: messages });
    },
    reconnectToStream: async () => null,
  };
  const chat = new Chat({ transport });
  await view(chat, "a", drawTool);
  await step(() => source.send("email them and pay"));
  await settle();
  expect(source.status).toBe("failed");
  expect(source.canRetry).toBe(true);
  expect(source.error).toBe(TRY_AGAIN);
  await step(() => source.retry());
  await settle();
  expect(source.turns.at(-1)!.text).toBe("Both done.");
  expect(ran).toEqual(["sendEmail", "pay"]);
});

const custom = (kind: `${string}.${string}`): UIMessageChunk => ({ type: "custom", kind });
/** A finished reply holding only these chunks. */
async function only(...chunks: UIMessageChunk[]) {
  const { chat, requests } = sharedChat();
  await view(chat, "a", drawTool);
  await step(() => source.send("hello"));
  await step(() => requests[0].push({ type: "start" }, { type: "start-step" }, ...chunks, { type: "finish" }));
  await step(() => requests[0].end());
  return requests;
}

// @ai-sdk/anthropic opens every reply with message_start, so a reply with no words is never without parts.
it.each(["anthropic.message_start", "anthropic.mcp_tool_listing", "anthropic.fallback"] as const)(
  "fails a reply that holds nothing but %s, which no person sees and ran nothing, and asks again",
  async (kind) => {
    const requests = await only(custom(kind));
    expect(source.status).toBe("failed");
    expect(source.error).toBe(TRY_AGAIN);
    expect(show()).toEqual([["user", "hello"], ["assistant", "", "failed"]]);
    await step(() => source.retry());
    expect(requests).toHaveLength(2);
  },
);

// A file the model made, and a kind nobody here knows: either may be something it did.
it.each(["anthropic.container_upload", "other.thing"] as const)("does not ask again for a reply that is only %s", async (kind) => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  await only(custom("anthropic.message_start"), custom(kind));
  expect(source.status).toBe("ready");
  expect(source.canRetry).toBe(false);
});

it("goes on from a tool's result when the next step brought only the provider's bookkeeping", async () => {
  const { chat, requests } = sharedChat();
  await view(chat, "a", drawTool);
  await step(() => source.send("email them"));
  await step(() =>
    requests[0].push({ type: "start" }, ...toolDone, { type: "start-step" }, custom("anthropic.message_start")),
  );
  await step(() => requests[0].fail());
  expect(source.canRetry).toBe(true);
  await step(() => source.retry());
  expect(requests[1].sent.at(-1)!.parts).toContainEqual(expect.objectContaining({ type: "tool-sendEmail", output: "sent" }));
});

/** The screen over a chat whose headers take a while, as a token that has to be fetched does. */
async function slowHeaders() {
  const posted: string[] = [];
  const chat = new Chat<UIMessage>({
    transport: new DefaultChatTransport({
      headers: async () => {
        await new Promise((done) => setTimeout(done, 300));
        return {};
      },
      fetch: async (_url, init) => {
        if (init!.signal!.aborted) throw new DOMException("aborted", "AbortError");
        posted.push((JSON.parse(init!.body as string) as { messages: UIMessage[] }).messages.map((m) => (m.parts[0] as { text: string }).text).join("|"));
        const chunks = [{ type: "start" }, ...said("Answer"), { type: "finish" }];
        return new Response(chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join(""), { headers: { "content-type": "text/event-stream" } });
      },
    }),
  });
  function Page() {
    source = useAiSdk(useChat({ chat }));
    return <Screenful source={source} title="Ask" suggestions={["Where is it?"]} />;
  }
  document.body.append(host);
  await act(async () => root.render(<Page />));
  const box = () => host.querySelector("textarea")!;
  const button = (name: string) => [...host.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name);
  return {
    posted,
    box,
    button,
    async write(text: string) {
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box(), text);
        box().dispatchEvent(new Event("input", { bubbles: true }));
      });
    },
    press: (name: string) => act(async () => button(name)!.click()),
    wait: (ms: number) => act(() => new Promise<void>((done) => setTimeout(done, ms))),
  };
}

it.each(["New chat", "Stop"])("%s while the headers load: what is written next is sent, never dropped", async (how) => {
  const screen = await slowHeaders();
  await screen.write("one");
  await screen.press("Send");
  await screen.wait(20);
  await screen.press(how);
  await screen.write("two");
  // Still winding down: Send is off, and Enter or a press leaves the words where they are.
  expect(screen.button("Send")!.disabled).toBe(true);
  await screen.press("Send");
  expect(screen.box().value).toBe("two");
  await screen.wait(400);
  expect(screen.button("Send")!.disabled).toBe(false);
  await screen.press("Send");
  await screen.wait(500);
  expect(screen.box().value).toBe("");
  expect(screen.posted).toEqual([how === "Stop" ? "one|two" : "two"]);
  expect(host.textContent).toContain("Answer");
  host.remove();
});

it("an emptied chat that is still winding down shows no reply being written", async () => {
  const screen = await slowHeaders();
  await screen.write("one");
  await screen.press("Send");
  await screen.wait(20);
  await screen.press("New chat");
  expect(source.status).toBe("ready");
  expect(source.canSend).toBe(false);
  expect(host.querySelectorAll(".orr-message")).toHaveLength(0);
  expect(screen.button("Stop")).toBeUndefined();
  expect(screen.button("Where is it?")!.disabled).toBe(true);
  await screen.wait(400);
  expect(source.canSend).toBe(true);
  expect(screen.button("Where is it?")!.disabled).toBe(false);
  host.remove();
});
