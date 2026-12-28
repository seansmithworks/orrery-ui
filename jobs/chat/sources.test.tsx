// @vitest-environment jsdom
// One set of rules for every source: a hand-written Reply, textStream, and the real useChat (no model behind it).
import { Chat, useChat } from "@ai-sdk/react";
import type { ChatTransport, UIMessage, UIMessageChunk } from "ai";
import { StrictMode, act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CUT_OFF, FAILED, type ChatSource, type Reply } from "./source";
import { textStream } from "./textStream";
import { useAiSdk } from "./useAiSdk";
import { useReply } from "./useReply";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SECRET = "upstream 500: key sk-raw is wrong";
type Asked = { role: string; text: string }[];
type Request = { asked: Asked; signal: AbortSignal; push(piece: string): void; end(): void; fail(): void };

/** A stream the test feeds by hand, which breaks off when its signal aborts, as a fetch body does. */
function manual<T>(signal: AbortSignal) {
  let controller!: ReadableStreamDefaultController<T>;
  let open = true;
  const stream = new ReadableStream<T>({ start: (c) => void (controller = c) });
  const settle = (how: () => void) => {
    if (!open) return;
    open = false;
    how();
  };
  signal.addEventListener("abort", () => settle(() => controller.error(new DOMException("aborted", "AbortError"))));
  return {
    stream,
    push: (value: T) => void (open && controller.enqueue(value)),
    end: () => settle(() => controller.close()),
    fail: () => settle(() => controller.error(new Error(SECRET))),
  };
}

type Kind = { name: string; requests: Request[]; useSource(): ChatSource };

// A kept conversation outlives its test, so each source gets its own.
let kinds = 0;

function handWritten(): Kind {
  const requests: Request[] = [];
  const reply: Reply = (turns, { signal }) => {
    const s = manual<string>(signal);
    requests.push({ asked: [...turns], signal, push: s.push, end: s.end, fail: s.fail });
    return (async function* () {
      const reader = s.stream.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return;
        yield value;
      }
    })();
  };
  const id = `test-${kinds++}`;
  return { name: "a hand-written Reply", requests, useSource: () => useReply(reply, { id }) };
}

function overHttp(): Kind {
  const requests: Request[] = [];
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    const s = manual<Uint8Array>(init.signal!);
    const { messages } = JSON.parse(init.body as string) as { messages: { role: string; content: string }[] };
    requests.push({
      asked: messages.map((m) => ({ role: m.role, text: m.content })),
      signal: init.signal!,
      push: (piece) => s.push(new TextEncoder().encode(piece)),
      end: s.end,
      fail: s.fail,
    });
    return new Response(s.stream);
  });
  const reply = textStream("/api/chat");
  const id = `test-${kinds++}`;
  return { name: "textStream", requests, useSource: () => useReply(reply, { id }) };
}

function aiSdk(): Kind {
  const requests: Request[] = [];
  const transport: ChatTransport<UIMessage> = {
    async sendMessages({ messages, abortSignal }) {
      const signal = abortSignal!;
      const s = manual<UIMessageChunk>(signal);
      let started = false;
      const start = () => {
        if (started) return;
        started = true;
        s.push({ type: "start" });
        s.push({ type: "text-start", id: "t" });
      };
      requests.push({
        asked: messages.map((m) => ({ role: m.role, text: m.parts.map((p) => (p.type === "text" ? p.text : "")).join("") })),
        signal,
        push: (delta) => {
          start();
          s.push({ type: "text-delta", id: "t", delta });
        },
        end: () => {
          if (started) s.push({ type: "text-end", id: "t" });
          s.push({ type: "finish" });
          s.end();
        },
        fail: s.fail,
      });
      return s.stream;
    },
    reconnectToStream: async () => null,
  };
  // Outside the component, as chat.md has it.
  const chat = new Chat<UIMessage>({ transport });
  return { name: "useAiSdk over useChat", requests, useSource: () => useAiSdk(useChat({ chat })) };
}

let host: HTMLDivElement;
let root: Root;
let mounted = false;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  mounted = true;
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  if (mounted) act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Lets streams, promises and a frame run. */
const settle = () => act(() => new Promise<void>((done) => setTimeout(done, 40)));

describe.each([handWritten, overHttp, aiSdk])("%o", (make) => {
  async function open(wrap: (ui: ReactNode) => ReactNode = (ui) => ui) {
    const kind = make();
    let source!: ChatSource;
    function Screen() {
      source = kind.useSource();
      return null;
    }
    const show = () => act(async () => root.render(wrap(<Screen />)));
    await show();
    const step = async (action: () => void) => {
      await act(async () => action());
      await settle();
    };
    const last = () => kind.requests.at(-1)!;
    return {
      kind,
      last,
      get source() {
        return source;
      },
      get turns() {
        return source.turns.map((t) => (t.end ? [t.role, t.text, t.end] : [t.role, t.text]));
      },
      send: (text: string) => step(() => source.send(text)),
      stop: () => step(() => source.stop()),
      retry: () => step(() => source.retry()),
      clear: () => step(() => source.clear()),
      /** The person visits another page of the app. */
      leave: () => act(async () => root.render(null)),
      back: async () => {
        await show();
        await settle();
      },
      push: (piece: string) => step(() => last().push(piece)),
      end: () => step(() => last().end()),
      fail: () => step(() => last().fail()),
      async answer(question: string, words: string) {
        await this.send(question);
        await this.push(words);
        await this.end();
      },
    };
  }

  it("keeps turns in order, waiting then streaming then ready", async () => {
    const chat = await open();
    expect(chat.source.status).toBe("ready");
    await chat.send("one");
    expect(chat.source.status).toBe("waiting");
    expect(chat.turns).toEqual([["user", "one"]]);
    await chat.push("Hel");
    expect(chat.source.status).toBe("streaming");
    expect(chat.turns).toEqual([["user", "one"], ["assistant", "Hel"]]);
    const id = chat.source.turns[1].id;
    await chat.push("lo");
    await chat.end();
    expect(chat.source.status).toBe("ready");
    expect(chat.source.turns[1].id).toBe(id);
    await chat.answer("two", "Second");
    expect(chat.turns).toEqual([["user", "one"], ["assistant", "Hello"], ["user", "two"], ["assistant", "Second"]]);
    expect(chat.last().asked).toEqual([
      { role: "user", text: "one" },
      { role: "assistant", text: "Hello" },
      { role: "user", text: "two" },
    ]);
    expect(new Set(chat.source.turns.map((t) => t.id)).size).toBe(4);
  });

  it("only the running reply is streaming", async () => {
    const chat = await open();
    const streaming = () => chat.source.turns.map((t) => !!t.streaming);
    await chat.answer("one", "First");
    expect(streaming()).toEqual([false, false]);
    await chat.send("two");
    await chat.push("Half");
    expect(streaming()).toEqual([false, false, false, true]);
    await chat.stop();
    expect(streaming()).toEqual([false, false, false, false]);
  });

  it("says when a retry can be offered", async () => {
    const chat = await open();
    expect(chat.source.canRetry).toBe(false);
    await chat.send("one");
    expect(chat.source.canRetry).toBe(false);
    await chat.push("Half");
    expect(chat.source.canRetry).toBe(false);
    await chat.end();
    expect(chat.source.canRetry).toBe(true);
    await chat.send("two");
    await chat.stop();
    expect(chat.source.canRetry).toBe(true);
    await chat.send("three");
    await chat.fail();
    expect(chat.source.canRetry).toBe(true);
  });

  it("stop aborts and keeps the words", async () => {
    const chat = await open();
    await chat.send("one");
    await chat.push("Half");
    await chat.stop();
    expect(chat.last().signal.aborted).toBe(true);
    await chat.push(" more");
    expect(chat.source.status).toBe("ready");
    expect(chat.source.error).toBeUndefined();
    expect(chat.turns).toEqual([["user", "one"], ["assistant", "Half", "stopped"]]);
  });

  it("stop before any words leaves a stopped reply to retry", async () => {
    const chat = await open();
    await chat.send("one");
    await chat.stop();
    expect(chat.source.status).toBe("ready");
    expect(chat.turns).toEqual([["user", "one"], ["assistant", "", "stopped"]]);
    await chat.retry();
    await chat.push("Now");
    await chat.end();
    expect(chat.turns).toEqual([["user", "one"], ["assistant", "Now"]]);
  });

  it("a failure midway keeps the words and says so plainly", async () => {
    const chat = await open();
    await chat.send("one");
    await chat.push("Half");
    await chat.fail();
    expect(chat.source.status).toBe("failed");
    expect(chat.source.error).toBe(CUT_OFF);
    expect(chat.turns).toEqual([["user", "one"], ["assistant", "Half", "failed"]]);
    expect(vi.mocked(console.error).mock.calls.flat().map(String).join()).toContain(SECRET);
  });

  it("a failed reply stays marked after the next question", async () => {
    const chat = await open();
    await chat.send("one");
    await chat.push("Half");
    await chat.fail();
    await chat.answer("two", "Whole");
    expect(chat.source.status).toBe("ready");
    expect(chat.source.error).toBeUndefined();
    expect(chat.turns).toEqual([["user", "one"], ["assistant", "Half", "failed"], ["user", "two"], ["assistant", "Whole"]]);
    // And it keeps the words it failed with.
    expect(chat.source.turns[1].error).toBe(CUT_OFF);
  });

  it("an empty reply is a failed one", async () => {
    const chat = await open();
    await chat.send("one");
    await chat.end();
    expect(chat.source.status).toBe("failed");
    expect(chat.source.error).toBe(FAILED);
    expect(chat.turns).toEqual([["user", "one"], ["assistant", "", "failed"]]);
  });

  it("retry replaces the last reply", async () => {
    const chat = await open();
    await chat.answer("one", "First");
    await chat.retry();
    expect(chat.source.status).toBe("waiting");
    expect(chat.turns).toEqual([["user", "one"]]);
    expect(chat.last().asked).toEqual([{ role: "user", text: "one" }]);
    await chat.push("Better");
    await chat.end();
    expect(chat.turns).toEqual([["user", "one"], ["assistant", "Better"]]);
  });

  it("retry answers an unanswered question", async () => {
    const chat = await open();
    await chat.send("one");
    await chat.fail();
    await chat.retry();
    expect(chat.source.status).toBe("waiting");
    await chat.push("There");
    await chat.end();
    expect(chat.turns).toEqual([["user", "one"], ["assistant", "There"]]);
    expect(chat.source.error).toBeUndefined();
  });

  it("does not start a second reply while one is running", async () => {
    const chat = await open();
    await act(async () => {
      chat.source.send("one");
      chat.source.send("same tick");
    });
    await settle();
    await chat.send("later");
    await chat.retry();
    await chat.push("Only");
    await chat.end();
    expect(chat.kind.requests).toHaveLength(1);
    expect(chat.turns).toEqual([["user", "one"], ["assistant", "Only"]]);
  });

  it("ignores a send of spaces, and a stop or retry with nothing to do", async () => {
    const chat = await open();
    await chat.send("  ");
    await chat.stop();
    await chat.retry();
    expect(chat.kind.requests).toHaveLength(0);
    expect(chat.turns).toEqual([]);
    expect(chat.source.status).toBe("ready");
  });

  describe.each([
    ["plain", (ui: ReactNode) => ui],
    ["StrictMode", (ui: ReactNode) => <StrictMode>{ui}</StrictMode>],
  ])("another page and back, %s", (_name, wrap) => {
    it("keeps the conversation", async () => {
      const chat = await open(wrap);
      await chat.answer("one", "First");
      await chat.leave();
      await chat.back();
      expect(chat.turns).toEqual([["user", "one"], ["assistant", "First"]]);
      expect(chat.source.status).toBe("ready");
      await chat.answer("two", "Second");
      expect(chat.kind.requests).toHaveLength(2);
      expect(chat.last().asked).toHaveLength(3);
    });

    it("goes on with a reply while away, and has it on return", async () => {
      const chat = await open(wrap);
      await chat.send("one");
      await chat.push("Half");
      await chat.leave();
      await settle();
      expect(chat.last().signal.aborted).toBe(false);
      await chat.push(" and");
      await chat.push(" whole");
      await chat.end();
      await chat.back();
      expect(chat.turns).toEqual([["user", "one"], ["assistant", "Half and whole"]]);
      expect(chat.source.status).toBe("ready");
      expect(chat.kind.requests).toHaveLength(1);
    });

    it("can stop a reply it comes back to", async () => {
      const chat = await open(wrap);
      await chat.send("one");
      await chat.push("Half");
      await chat.leave();
      await chat.back();
      expect(chat.source.status).toBe("streaming");
      await chat.stop();
      expect(chat.last().signal.aborted).toBe(true);
      expect(chat.turns).toEqual([["user", "one"], ["assistant", "Half", "stopped"]]);
    });
  });

  it("clear stops the running reply and empties the conversation, for good", async () => {
    const chat = await open();
    await chat.answer("one", "First");
    await chat.send("two");
    await chat.push("Half");
    await chat.clear();
    expect(chat.last().signal.aborted).toBe(true);
    await chat.push(" late");
    expect(chat.turns).toEqual([]);
    expect(chat.source.status).toBe("ready");
    expect(chat.source.canRetry).toBe(false);
    await chat.leave();
    await chat.back();
    expect(chat.turns).toEqual([]);
    await chat.answer("three", "Third");
    expect(chat.turns).toEqual([["user", "three"], ["assistant", "Third"]]);
    expect(chat.last().asked).toEqual([{ role: "user", text: "three" }]);
  });

  it.each(["waiting", "failed", "stopped"])("clear leaves nothing of a %s reply", async (state) => {
    const chat = await open();
    await chat.send("one");
    if (state === "failed") await chat.fail();
    if (state === "stopped") await chat.stop();
    await chat.clear();
    expect(chat.turns).toEqual([]);
    expect(chat.source.status).toBe("ready");
    expect(chat.source.error).toBeUndefined();
  });

  it("two conversations stay apart", async () => {
    const [a, b] = [make(), make()];
    const sources: ChatSource[] = [];
    function Screen({ kind, i }: { kind: Kind; i: number }) {
      sources[i] = kind.useSource();
      return null;
    }
    const show = () => act(async () => root.render([a, b].map((kind, i) => <Screen key={i} kind={kind} i={i} />)));
    await show();
    await act(async () => sources[0].send("for a"));
    await settle();
    expect(sources[1].turns).toEqual([]);
    await act(async () => sources[1].send("for b"));
    await settle();
    await act(async () => root.render(null));
    await show();
    await act(async () => sources[0].clear());
    await settle();
    expect(sources[0].turns).toEqual([]);
    expect(sources[1].turns.map((t) => t.text)).toEqual(["for b"]);
  });

  it("works under StrictMode", async () => {
    const chat = await open((ui) => <StrictMode>{ui}</StrictMode>);
    await chat.send("one");
    expect(chat.last().signal.aborted).toBe(false);
    await chat.push("Fine");
    await chat.end();
    expect(chat.kind.requests).toHaveLength(1);
    expect(chat.turns).toEqual([["user", "one"], ["assistant", "Fine"]]);
  });
});
