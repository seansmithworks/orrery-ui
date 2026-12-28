// @vitest-environment jsdom
// What the screen draws from a ChatSource, where it puts focus and what it says. How it looks, scrolls and fits a phone:
// example/kit/chat-screen.kit.spec.ts.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Chat } from "./Chat";
import { CUT_OFF, FAILED, STOPPED_EARLY, type ChatProps, type ChatSource, type ChatTurn } from "./source";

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
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const source = (over: Partial<ChatSource> = {}): ChatSource => ({
  turns: [],
  status: "ready",
  canRetry: false,
  canSend: true,
  send: vi.fn(),
  stop: vi.fn(),
  retry: vi.fn(),
  clear: vi.fn(),
  ...over,
});
const words = { title: "Ask about your garden", suggestions: ["What can I plant in October?", "Plan my watering"] };
const draw = (over: Partial<ChatSource> = {}, props: Partial<ChatProps> = {}) => {
  const given = source(over);
  act(() => root.render(<Chat {...words} {...props} source={given} />));
  return given;
};
const all = (selector: string) => [...host.querySelectorAll<HTMLElement>(selector)];
const buttons = (name: string) =>
  all("button").filter((b) => (b.getAttribute("aria-label") ?? b.textContent) === name);
const status = () => all(".orr-chat__status")[0].textContent;
const messages = () => all(".orr-message");

const question: ChatTurn = { id: "q", role: "user", text: "When do I water?\nEvery day?" };
const answer: ChatTurn = { id: "a", role: "assistant", text: "In the **morning**." };

it("empty: the title, the words and the suggestions, and a press sends one and moves focus to the box", () => {
  const given = draw({}, { description: "Watering, pests and planting." });
  expect(all("h2")[0].textContent).toBe(words.title);
  expect(host.textContent).toContain("Watering, pests and planting.");
  expect(all('[role="group"] button').map((b) => b.textContent)).toEqual(words.suggestions);
  // An empty log is no stop for the Tab key.
  expect(all('[role="log"]')[0].tabIndex).toBe(-1);
  act(() => buttons("Plan my watering")[0].click());
  expect(given.send).toHaveBeenCalledExactlyOnceWith("Plan my watering");
  expect(document.activeElement).toBe(all("textarea")[0]);
});

it("on a touch screen a pressed suggestion does not open the keyboard", () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === "(pointer: coarse)",
    addEventListener() {},
    removeEventListener() {},
  }));
  draw();
  act(() => buttons("Plan my watering")[0].click());
  expect(document.activeElement).toBe(all('[role="log"]')[0]);
});

it("no suggestions: no empty group", () => {
  draw({}, { suggestions: [] });
  expect(all('[role="group"]')).toEqual([]);
});

it("the person's words as they typed them, the reply as markdown", () => {
  draw({ turns: [question, answer], canRetry: true });
  expect(messages()[0].querySelector(".orr-message__body")!.textContent).toBe(question.text);
  expect(messages()[1].querySelector("strong")!.textContent).toBe("morning");
  expect(all(".orr-message h2")).toEqual([]);
  expect(status()).toBe("");
});

it("a body is drawn in place of the text", () => {
  draw({ turns: [question, { ...answer, body: <b>a tool</b> }] });
  expect(messages()[1].querySelector(".orr-message__body")!.textContent).toBe("a tool");
});

it("waiting and streaming are one message, which says it is being written, and Send is Stop", () => {
  const given = draw({ turns: [question], status: "waiting" });
  const reply = messages()[1];
  expect(reply.getAttribute("aria-busy")).toBe("true");
  expect(status()).toBe("Writing a reply");
  // Seen, and not read a second time.
  expect(reply.querySelector("[aria-hidden]")!.textContent).toBe("Writing a reply");
  act(() => buttons("Stop")[0].click());
  expect(given.stop).toHaveBeenCalledOnce();

  draw({ turns: [question, { ...answer, text: "In the", streaming: true }], status: "streaming" });
  expect(messages()[1]).toBe(reply);
  expect(reply.querySelector(".orr-message__body")!.textContent).toBe("In the");
  expect(status()).toBe("Writing a reply");

  // Finished: the log reads the reply, so the line says nothing.
  draw({ turns: [question, answer], canRetry: true });
  expect(messages()[1]).toBe(reply);
  expect(reply.hasAttribute("aria-busy")).toBe(false);
  expect(reply.hasAttribute("aria-live")).toBe(false);
  expect(status()).toBe("");
});

it("stopped: keeps the words, says so once, and offers Retry", () => {
  const given = draw({ turns: [question, { ...answer, text: "In the", end: "stopped" }], canRetry: true });
  const reply = messages()[1];
  expect(reply.dataset.status).toBe("stopped");
  expect(status()).toBe(reply.querySelector(".orr-message__note")!.textContent);
  expect(status()).not.toBe("");
  // The status line says it, so the log does not.
  expect(reply.getAttribute("aria-live")).toBe("off");
  act(() => buttons("Retry")[0].click());
  expect(given.retry).toHaveBeenCalledOnce();
});

it("stopped before a word: nothing to copy", () => {
  draw({ turns: [question, { ...answer, text: "", end: "stopped" }], canRetry: true });
  expect(buttons("Copy")).toEqual([]);
  expect(buttons("Retry")).toHaveLength(1);
});

it("an older failed reply keeps its words, and one saved without them says what it can see", () => {
  const next: ChatTurn[] = [{ ...question, id: "u2" }, { ...answer, id: "a9" }];
  const older = (turn: Partial<ChatTurn>) => {
    draw({ turns: [question, { ...answer, end: "failed", ...turn }, ...next] });
    return messages()[1].querySelector(".orr-message__error p")!.textContent;
  };
  expect(older({ error: STOPPED_EARLY })).toBe(STOPPED_EARLY);
  expect(older({})).toBe(CUT_OFF);
  expect(older({ text: "" })).toBe(FAILED);
});

it("failed: the source's own words, said once, and Try again", () => {
  const given = draw({ turns: [question, { ...answer, end: "failed" }], status: "failed", error: FAILED, canRetry: true });
  expect(messages()[1].querySelector(".orr-message__error p")!.textContent).toBe(FAILED);
  expect(messages()[1].getAttribute("aria-live")).toBe("off");
  expect(status()).toBe(FAILED);
  act(() => buttons("Try again")[0].click());
  expect(given.retry).toHaveBeenCalledOnce();
});

it("no Retry and no Try again when the source can't", () => {
  draw({ turns: [question, { ...answer, end: "failed" }], status: "failed", error: STOPPED_EARLY });
  expect(host.textContent).toContain(STOPPED_EARLY);
  expect(buttons("Try again")).toEqual([]);
  draw({ turns: [question, { ...answer, end: "stopped" }] });
  expect(buttons("Retry")).toEqual([]);
});

it("only the last reply can be asked for again, and only it has the source's error", () => {
  draw({
    turns: [
      question,
      answer,
      { ...question, id: "q2" },
      { ...answer, id: "a2", end: "failed" },
      { ...question, id: "q3" },
      { ...answer, id: "a3", end: "failed" },
    ],
    status: "failed",
    error: FAILED,
    canRetry: true,
  });
  expect(buttons("Retry")).toEqual([]);
  expect(buttons("Try again")).toHaveLength(1);
  expect(messages()[5].contains(buttons("Try again")[0])).toBe(true);
  expect(host.textContent!.split(FAILED)).toHaveLength(3); // the message and the status line
});

it("the author names the replies, and the note is the box's description", () => {
  draw({ turns: [question, answer] }, { author: "Fern", note: "Not real" });
  expect(messages().map((m) => m.querySelector(".orr-message__author")!.textContent)).toEqual(["You", "Fern"]);
  const box = all("textarea")[0];
  expect(document.getElementById(box.getAttribute("aria-describedby")!)!.textContent).toBe("Not real");
});

it("draws on the server", () => {
  expect(renderToString(<Chat {...words} source={source()} />)).toContain(words.title);
});

it("New chat is there only once there is a conversation, and a press clears it and moves focus to the box", () => {
  draw();
  expect(buttons("New chat")).toHaveLength(0);
  const given = draw({ turns: [question, answer] });
  act(() => buttons("New chat")[0].click());
  expect(given.clear).toHaveBeenCalledTimes(1);
  expect(document.activeElement).toBe(host.querySelector("textarea"));
});

it("on a touch screen New chat does not open the keyboard", () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === "(pointer: coarse)",
    addEventListener() {},
    removeEventListener() {},
  }));
  const given = draw({ turns: [question, answer] });
  act(() => buttons("New chat")[0].click());
  expect(given.clear).toHaveBeenCalled();
  expect(document.activeElement).toBe(host.querySelector(".orr-thread"));
});

it("the header holds the title and New chat, and only New chat when there is no title", () => {
  draw({ turns: [question, answer] });
  expect(all(".orr-chat__head h2")[0].textContent).toBe(words.title);
  draw({ turns: [question, answer] }, { title: "" });
  expect(all(".orr-chat__head h2")).toHaveLength(0);
  expect(all(".orr-chat__head button")).toHaveLength(1);
});

const type = (text: string) =>
  act(() => {
    const box = host.querySelector("textarea")!;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box, text);
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });

it("New chat keeps a half-typed message: the person wrote it", () => {
  draw({ turns: [question, answer] });
  type("And in Nov");
  act(() => buttons("New chat")[0].click());
  draw();
  expect(messages()).toHaveLength(0);
  expect(host.querySelector("textarea")!.value).toBe("And in Nov");
});

it("while the source can't send, neither Send nor a suggestion takes a press, and the words stay", () => {
  const given = draw({ canSend: false });
  type("Hello");
  act(() => buttons("Send")[0].click());
  act(() => buttons("Plan my watering")[0].click());
  expect(given.send).not.toHaveBeenCalled();
  expect(host.querySelector("textarea")!.value).toBe("Hello");
});
