// @vitest-environment jsdom
// Chat with a `draw`: which words and parts it shows, what it says and copies, and that without one nothing changes.
// How a reply is split: blocks.test.ts.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Chat } from "./Chat";
import { FAILED, type ChatSource, type ChatTurn, type DrawPart } from "./source";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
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
  vi.restoreAllMocks();
});

function Throws(): ReactNode {
  throw new Error("a part that can't be drawn");
}
type Node = { type: string; text?: string };
const draw: DrawPart = (node, { send, busy }) => {
  const { type, text = "" } = node as Node;
  if (type === "Button")
    return {
      element: (
        <button className="part" disabled={busy} onClick={() => send(text)}>
          {text}
        </button>
      ),
      copy: "",
      name: "1 button",
    };
  if (type === "Breaks") throw new Error("draw itself broke");
  if (type === "Throws") return { element: <Throws />, copy: "never", name: "Never" };
  if (type !== "Table") return null;
  return { element: <div className="part">{text}</div>, copy: `rows of ${text}`, name: `Table, ${text}` };
};
const line = (type: string, text?: string) => JSON.stringify({ type, text });
const fence = (...lines: string[]) => `\`\`\`orrery\n${lines.join("\n")}\n\`\`\``;

const question: ChatTurn = { id: "q", role: "user", text: "What first?" };
const reply = (text: string, over: Partial<ChatTurn> = {}): ChatTurn => ({ id: "a", role: "assistant", text, ...over });
const show = (turn: ChatTurn, over: Partial<ChatSource> = {}, given: DrawPart | undefined = draw) => {
  const source: ChatSource = {
    turns: [question, turn],
    status: turn.streaming ? "streaming" : "ready",
    canSend: !turn.streaming,
    canRetry: !turn.streaming,
    send: vi.fn(),
    stop: vi.fn(),
    retry: vi.fn(),
    clear: vi.fn(),
    ...over,
  };
  act(() => root.render(<Chat title="Ask" suggestions={[]} source={source} draw={given} />));
  return source;
};
const all = (selector: string) => [...host.querySelectorAll<HTMLElement>(selector)];
const body = () => all(".orr-message__body")[1];
const parts = () => all(".part").map((p) => p.textContent);
const button = (name: string) =>
  all("button").find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name) as HTMLButtonElement | undefined;
const said = () => all(".orr-chat__status")[0].textContent;

it("a reply that draws nothing has the same markup with a draw and without, and without one a fence is only code", () => {
  const markup = (text: string, given?: DrawPart) => {
    const source = { turns: [question, reply(text)], status: "ready", canSend: true, canRetry: true } as unknown as ChatSource;
    return renderToStaticMarkup(<Chat title="Ask" suggestions={[]} source={source} draw={given} />);
  };
  const words = "Use the **spinach**.\n\n```ts\nconst a = 1;\n```\n";
  expect(markup(words, draw)).toBe(markup(words));
  expect(markup(`Hi.\n\n${fence(line("Table", "8 rows"))}`)).toContain('<code class="language-orrery');
});

it("a reply with a body of its own is never an empty one", () => {
  show(reply("", { body: <b>a tool</b> }));
  expect(body().textContent).toBe("a tool");
  expect(all(".orr-message")[1].dataset.status).toBe("done");
});

it("words, then the parts below them, then what is on its way", () => {
  show(reply("Use the **spin", { streaming: true }));
  expect(body().textContent).toBe("Use the spin");
  show(reply(`Use the **spinach**.\n\n\`\`\`orr`, { streaming: true }));
  expect(body().textContent).toBe("Use the spinach.");
  show(reply(`Use the **spinach**.\n\n\`\`\`orrery\n{"type":"Table","te`, { streaming: true }));
  expect(body().textContent).toBe("Use the spinach.Adding a table");
  // Seen, and not read out: the status line says a reply is being written.
  expect(body().querySelector("[aria-hidden]")!.textContent).toBe("Adding a table");
  expect(said()).toBe("Writing a reply");
  show(reply(`Use the **spinach**.\n\n\`\`\`orrery\n${line("Table", "8 rows")}\n`, { streaming: true }));
  expect(parts()).toEqual(["8 rows"]);
  const first = all(".part")[0];
  show(reply(`Use the **spinach**.\n\n${fence(line("Table", "8 rows"), line("Button", "And then?"))}`));
  expect(parts()).toEqual(["8 rows", "And then?"]);
  // The same element: a part is never drawn over again while the rest arrives.
  expect(all(".part")[0]).toBe(first);
  expect(body().firstElementChild!.textContent).toBe("Use the spinach.");
});

it("a reply that opens with a part says it is being written until then", () => {
  show(reply("```orrery\n", { streaming: true }));
  expect(body().textContent).toBe("Writing a reply");
});

it("the words are read by the log, the parts by one line", () => {
  show(reply("Use it.\n\n```orrery\n", { streaming: true }));
  show(reply(`Use it.\n\n${fence(line("Table", "8 rows"), line("Button", "And then?"))}`));
  expect(all(".part")[0].closest("[aria-live]")!.getAttribute("aria-live")).toBe("off");
  expect(all(".orr-message")[1].hasAttribute("aria-live")).toBe(false);
  expect(said()).toBe("Table, 8 rows. 1 button.");
});

it("a button waits for the reply to end, then sends its words and moves focus to the box", () => {
  const text = `Use it.\n\n\`\`\`orrery\n${line("Button", "And then?")}\n`;
  show(reply(text, { streaming: true }));
  expect(button("And then?")!.disabled).toBe(true);
  const source = show(reply(text));
  expect(button("And then?")!.disabled).toBe(false);
  act(() => button("And then?")!.click());
  expect(source.send).toHaveBeenCalledExactlyOnceWith("And then?");
  expect(document.activeElement).toBe(host.querySelector("textarea"));
});

it("a part that can't be drawn, isn't JSON or breaks while drawing leaves the rest, and says so", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  for (const bad of [line("Nope"), "{{", line("Throws"), line("Breaks")]) {
    show(reply(`Use it.\n\n${fence(line("Table", "8 rows"), bad, line("Table", "2 rows"))}`));
    expect(parts()).toEqual(["8 rows", "2 rows"]);
    expect(body().textContent).toBe("Use it.8 rows2 rowsPart of this reply couldn't be drawn.");
    expect(said()).toBe("Table, 8 rows. Table, 2 rows. Part of this reply couldn't be drawn.");
  }
});

it("stopped: keeps the words and the finished parts, and says nothing of the one it was on", () => {
  show(reply(`Use it.\n\n\`\`\`orrery\n${line("Table", "8 rows")}\n{"type":"Ta`, { end: "stopped" }));
  expect(body().textContent).toBe("Use it.8 rows");
  expect(said()).toBe("Stopped. Table, 8 rows.");
  expect(button("Retry")).toBeDefined();
});

it("no words and nothing drawn is a failed reply", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const source = show(reply(fence(line("Nope"))));
  expect(all(".orr-message")[1].dataset.status).toBe("failed");
  expect(all(".orr-message__error p")[0].textContent).toBe(FAILED);
  expect(said()).toBe(FAILED);
  expect(button("Copy")).toBeUndefined();
  act(() => button("Try again")!.click());
  expect(source.retry).toHaveBeenCalledOnce();
});

it("copies the words and then the parts, never code", async () => {
  const writeText = vi.fn(async () => {});
  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
  show(reply(`Use the **spinach**.\n\n${fence(line("Table", "8 rows"), line("Button", "And then?"), "{{")}`));
  await act(async () => button("Copy")!.click());
  expect(writeText).toHaveBeenCalledExactlyOnceWith("Use the **spinach**.\n\nrows of 8 rows");
  vi.unstubAllGlobals();
});

it("a drawn button waits while the source can't take a message, busy or not", () => {
  const given = vi.fn(draw);
  show(reply(fence(line("Table", "a"))), { canSend: false }, given);
  expect(given.mock.lastCall![1].busy).toBe(true);
  show(reply(fence(line("Table", "a"))), {}, given);
  expect(given.mock.lastCall![1].busy).toBe(false);
});

it("the line about a part that couldn't be drawn is read once, by the status line", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  show(reply(`Use it.\n\n${fence(line("Nope"))}`));
  expect(said()).toBe("Part of this reply couldn't be drawn.");
  expect(all(".orr-chat__undrawn")[0].getAttribute("aria-live")).toBe("off");
});
