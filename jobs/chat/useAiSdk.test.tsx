// @vitest-environment jsdom
// What is only useAiSdk's: how useChat's messages become turns. The shared rules are in sources.test.tsx.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { FAILED, type AiSdkChat, type ChatSource } from "./source";
import { useAiSdk } from "./useAiSdk";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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
  draw(fake({ messages: [user] }));
  expect(source.status).toBe("ready");
  expect(source.turns).toHaveLength(1);
});
