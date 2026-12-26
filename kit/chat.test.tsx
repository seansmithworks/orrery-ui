// @vitest-environment jsdom
// What the chat parts say to a screen reader and where they put keyboard focus: Thread, Message, Composer, CodeBlock.
import { act, createRef, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CodeBlock,
  Composer,
  Message,
  Thread,
  type MessageStatus,
} from "./index";

// React's act() needs this flag outside a test renderer.
(
  globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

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
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const draw = (ui: ReactNode) => act(() => root.render(ui));
const $ = <E extends HTMLElement = HTMLElement>(selector: string) =>
  host.querySelector<E>(selector)!;
const named = (label: string) => $(`[aria-label="${label}"]`);
/** Focuses a control and presses it, as Enter does. Async, so what follows the change (an observer) has run too. */
const press = (el: HTMLElement) =>
  act(async () => {
    el.focus();
    el.click();
  });
const type = (text: string) =>
  act(() => {
    const box = $<HTMLTextAreaElement>("textarea");
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value",
    )!.set!.call(box, text);
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
const key = (el: HTMLElement, init: KeyboardEventInit) =>
  act(() => {
    el.dispatchEvent(
      new KeyboardEvent("keydown", {
        bubbles: true,
        cancelable: true,
        ...init,
      }),
    );
  });

describe("Thread", () => {
  it("attaches a caller's stable ref once, not on every render", () => {
    const seen: string[] = [];
    const ref = (el: HTMLDivElement | null) => {
      seen.push(el ? "attached" : "let go");
    };
    for (const words of ["One", "One more", "One more word"])
      draw(<Thread.Root ref={ref}>{words}</Thread.Root>);
    expect(seen).toEqual(["attached"]);
    draw(null);
    expect(seen).toEqual(["attached", "let go"]);
  });

  it("gives a caller's ref the log", () => {
    const log = createRef<HTMLDivElement>();
    draw(<Thread.Root ref={log}>{null}</Thread.Root>);
    expect(log.current?.getAttribute("role")).toBe("log");
  });

  it("is a polite log that takes focus, so it scrolls from the keyboard, with a name that can be replaced", () => {
    draw(
      <Thread.Root>
        <Thread.Day dateTime="2026-12-19">Today</Thread.Day>
      </Thread.Root>,
    );
    const log = $("[role=log]");
    expect(log.getAttribute("aria-live")).toBe("polite");
    expect(log.getAttribute("aria-label")).toBe("Conversation");
    expect(log.tabIndex).toBe(0);
    expect($("time").getAttribute("datetime")).toBe("2026-12-19");
    draw(<Thread.Root aria-labelledby="title">{null}</Thread.Root>);
    expect($("[role=log]").getAttribute("aria-label")).toBeNull();
  });

  function Chat({ from }: { from: MessageStatus }) {
    const [status, setStatus] = useState(from);
    return (
      <>
        <Thread.Root>
          <Message status={status} onRetry={() => setStatus("streaming")}>
            Two keys are old.
          </Message>
        </Thread.Root>
        <button onClick={() => setStatus("streaming")}>Elsewhere</button>
      </>
    );
  }

  it("takes the focus of a button that goes away with its press", async () => {
    draw(<Chat from="done" />);
    await press(named("Retry"));
    expect(named("Retry")).toBeNull();
    expect(document.activeElement).toBe($("[role=log]"));
  });

  it("takes it from Try again on an error too", async () => {
    draw(<Chat from="error" />);
    await press($(".orr-message__error button"));
    expect($(".orr-message__error")).toBeNull();
    expect(document.activeElement).toBe($("[role=log]"));
  });

  it("takes it when the whole message goes", async () => {
    const chat = (messages: ReactNode) => <Thread.Root>{messages}</Thread.Root>;
    draw(chat(<Message onRetry={() => {}}>Old</Message>));
    act(() => named("Retry").focus());
    await act(async () => root.render(chat(null)));
    expect(document.activeElement).toBe($("[role=log]"));
  });

  it('adds the arrow only for follow="question", out of what the log announces', () => {
    draw(<Thread.Root>{null}</Thread.Root>);
    expect($("[role=log] button")).toBeNull();
    draw(<Thread.Root follow="question">{null}</Thread.Root>);
    expect(named("Go to the end").closest("[aria-live]")!.getAttribute("aria-live")).toBe("off");
  });

  it("leaves focus alone when it is not on what goes away", async () => {
    draw(<Chat from="done" />);
    act(() => named("Retry").focus());
    const other = [...host.querySelectorAll("button")].at(-1)!;
    await press(other);
    expect(named("Retry")).toBeNull();
    expect(document.activeElement).toBe(other);
  });
});

describe("Message", () => {
  it("is an article named by its author, or by the name it is given", () => {
    const name = () => {
      const el = $("article");
      const by = el.getAttribute("aria-labelledby");
      return by
        ? document.getElementById(by)?.textContent
        : el.getAttribute("aria-label");
    };
    draw(<Message role="user">Hi</Message>);
    expect(name()).toBe("You");
    draw(<Message author="Orbit">Hi</Message>);
    expect(name()).toBe("Orbit");
    draw(<Message aria-label="Reply 3">Hi</Message>);
    expect(name()).toBe("Reply 3");
  });

  it("is busy only while it streams, and offers its actions once it is done", () => {
    const busy = (status: MessageStatus) => {
      draw(<Message status={status}>Hi</Message>);
      return [$("article").getAttribute("aria-busy"), Boolean(named("Copy"))];
    };
    expect(busy("streaming")).toEqual(["true", false]);
    expect(busy("error")).toEqual([null, false]);
    expect(busy("done")).toEqual([null, true]);
  });

  it("says it was stopped, in words of its own or the caller's, and keeps its actions", async () => {
    const onRetry = vi.fn();
    draw(
      <Message status="stopped" onRetry={onRetry} actions={<button>Share</button>}>
        Two keys
      </Message>,
    );
    expect($(".orr-message__body").textContent).toBe("Two keys");
    expect($(".orr-message__note").textContent).toBe("Stopped.");
    expect(named("Copy")).not.toBeNull();
    expect(host.textContent).toContain("Share");
    await press(named("Retry"));
    expect(onRetry).toHaveBeenCalledOnce();
    draw(<Message status="stopped" stopped="You stopped this reply." copyText={false} />);
    expect($(".orr-message__note").textContent).toBe("You stopped this reply.");
    draw(<Message>Two keys</Message>);
    expect($(".orr-message__note")).toBeNull();
  });

  it("says it failed, as error always did, with its words kept and Try again given onRetry", () => {
    const line = (status: MessageStatus, error?: string) => {
      draw(<Message status={status} error={error} onRetry={() => {}}>Two keys</Message>);
      expect($(".orr-message__body").textContent).toBe("Two keys");
      expect($(".orr-message__error button").textContent).toBe("Try again");
      return $(".orr-message__error p").textContent;
    };
    expect(line("failed")).toBe("The reply didn't finish.");
    expect(line("failed", "The connection dropped.")).toBe("The connection dropped.");
    expect(line("error")).toBe("This reply stopped before it finished.");
  });

  it("leaves the names, roles and tab stops its caller gave the elements in it", async () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(100);
    const wide = vi.spyOn(HTMLElement.prototype, "scrollWidth", "get");
    const said = (selector: string) =>
      ["role", "aria-label", "tabindex"].map((a) => $(selector).getAttribute(a));
    const words = (text: string) => (
      <Message>
        <pre id="own" role="region" aria-label="Shell script" tabIndex={-1}>{text}</pre>
        <pre id="named" aria-label="Shell script">{text}</pre>
        <pre id="plain">{text}</pre>
        <table id="table" role="presentation" tabIndex={-1}><tbody><tr><td>{text}</td></tr></tbody></table>
      </Message>
    );
    for (const width of [100, 400, 100]) {
      wide.mockReturnValue(width);
      await act(async () => root.render(words(`ls ${Math.random()}`)));
      expect(said("#own"), `${width}`).toEqual(["region", "Shell script", "-1"]);
      expect(said("#table"), `${width}`).toEqual(["presentation", null, "-1"]);
      const scrolls = width > 100;
      expect(said("#named")).toEqual([scrolls ? "group" : null, "Shell script", scrolls ? "0" : null]);
      expect(said("#plain")).toEqual(scrolls ? ["group", "Code", "0"] : [null, null, null]);
    }
  });

  it("names a task's box by whether it is done, and only one that has no name", async () => {
    const list = (done: boolean) => (
      <Message>
        <ul>
          <li><input id="task" type="checkbox" disabled checked={done} readOnly /> New key made</li>
          <li><label><input id="labelled" type="checkbox" disabled /> Accept terms</label></li>
          <li><input id="by" type="checkbox" disabled aria-labelledby="words" /> <span id="words">Old key</span></li>
          <li><input id="titled" type="checkbox" disabled title="Old key" /></li>
          <li><input id="own" type="checkbox" disabled aria-label="Old key" /></li>
        </ul>
      </Message>
    );
    const name = (id: string) => $(`#${id}`).getAttribute("aria-label");
    draw(list(false));
    expect(name("task")).toBe("Not done");
    await act(async () => root.render(list(true)));
    expect(name("task")).toBe("Done");
    expect(["labelled", "by", "titled", "own"].map(name)).toEqual([null, null, null, "Old key"]);
  });

  it("holds one feedback at a time and takes it back", async () => {
    const onFeedback = vi.fn();
    draw(<Message onFeedback={onFeedback}>Hi</Message>);
    const pressed = () =>
      ["Good reply", "Bad reply"].map((l) =>
        named(l).getAttribute("aria-pressed"),
      );
    expect(pressed()).toEqual(["false", "false"]);
    await press(named("Good reply"));
    expect(pressed()).toEqual(["true", "false"]);
    await press(named("Bad reply"));
    expect(pressed()).toEqual(["false", "true"]);
    await press(named("Bad reply"));
    expect(pressed()).toEqual(["false", "false"]);
    expect(onFeedback.mock.calls).toEqual([["good"], ["bad"], [null]]);
  });
});

describe("Copy", () => {
  const clipboard = (writeText: () => Promise<void>) =>
    vi.stubGlobal("navigator", { clipboard: { writeText } });

  it("says Copied in a status that was there before the press, until focus leaves", async () => {
    const write = vi.fn(async () => {});
    clipboard(write);
    draw(<Message copyText="Two keys">Two keys</Message>);
    const status = $("[role=status]");
    expect(status.textContent).toBe("");
    const button = named("Copy");
    await press(button);
    expect(write).toHaveBeenCalledWith("Two keys");
    expect(status.textContent).toBe("Copied");
    expect(document.activeElement).toBe(button);
    act(() => button.blur());
    expect(status.textContent).toBe("");
    expect(button.getAttribute("aria-label")).toBe("Copy");
  });

  it("claims nothing when the clipboard refuses", async () => {
    clipboard(() => Promise.reject(new Error("denied")));
    draw(<Message copyText="Two keys">Two keys</Message>);
    await press(named("Copy"));
    expect($("[role=status]").textContent).toBe("");
    expect(named("Copy")).not.toBeNull();
  });
});

describe("Composer", () => {
  function Desk({ onSend }: { onSend?: (text: string) => void }) {
    const [streaming, setStreaming] = useState(false);
    return (
      <Composer
        streaming={streaming}
        onStop={() => setStreaming(false)}
        onSend={(text) => {
          onSend?.(text);
          setStreaming(true);
        }}
      />
    );
  }

  it("names the box and reads the hint as its description", () => {
    draw(<Composer label="Reply to Ada" />);
    const box = $("textarea");
    expect(box.getAttribute("aria-label")).toBe("Reply to Ada");
    const hint = document.getElementById(box.getAttribute("aria-describedby")!);
    expect(hint?.textContent).toContain("Enter sends");
    draw(<Composer hint="" />);
    expect($("textarea").getAttribute("aria-describedby")).toBeNull();
  });

  it("sends on Enter, not on Shift+Enter, an input method's Enter or an empty draft", () => {
    const onSend = vi.fn();
    draw(<Composer onSend={onSend} />);
    const box = $("textarea");
    key(box, { key: "Enter" });
    type("Hello");
    key(box, { key: "Enter", shiftKey: true });
    key(box, { key: "Enter", isComposing: true });
    expect(onSend).not.toHaveBeenCalled();
    key(box, { key: "Enter" });
    expect(onSend.mock.calls).toEqual([["Hello"]]);
  });

  it("leaves an Enter that ends a composition alone, as Safari sends it: code 229, and composing already over", () => {
    const onSend = vi.fn();
    draw(<Composer onSend={onSend} defaultValue="にほんご" />);
    key($("textarea"), { key: "Enter", keyCode: 229 });
    expect(onSend).not.toHaveBeenCalled();
  });

  it("marks its own hint in a server's page, where kit.css hides it on a touch screen, and not a caller's", () => {
    const hint = (ui: ReactNode) => {
      host.innerHTML = renderToString(ui);
      return $(".orr-composer__hint");
    };
    expect(hint(<Composer />).textContent).toContain("Enter sends");
    expect(hint(<Composer />).hasAttribute("data-default")).toBe(true);
    expect(hint(<Composer hint="The keeper reads every message." />).hasAttribute("data-default")).toBe(false);
    host.innerHTML = "";
  });

  it("gives inputRef the text box, once", () => {
    const seen: string[] = [];
    const ref = (el: HTMLTextAreaElement | null) => {
      seen.push(el ? "attached" : "let go");
      el?.focus();
    };
    draw(<Composer inputRef={ref} />);
    expect(document.activeElement).toBe($("textarea"));
    draw(<Composer inputRef={ref} streaming />);
    expect(seen).toEqual(["attached"]);
  });

  describe("on a touch screen", () => {
    /** What the device answers yes to. */
    const device = (...yes: string[]) =>
      vi.stubGlobal("matchMedia", (query: string) => ({
        matches: yes.includes(query),
        addEventListener() {},
        removeEventListener() {},
      }));

    it("Enter is a new line, on the device's own keyboard, and no hint is drawn unless the caller writes one", () => {
      device("(pointer: coarse)");
      const onSend = vi.fn();
      draw(<Composer onSend={onSend} defaultValue="Hello" />);
      key($("textarea"), { key: "Enter", code: "Enter" });
      expect(onSend).not.toHaveBeenCalled();
      expect(host.textContent).not.toContain("Shift");
      expect($("textarea").getAttribute("aria-describedby")).toBeNull();
      act(() => named("Send").click());
      expect(onSend.mock.calls).toEqual([["Hello"]]);
      draw(<Composer hint="The keeper reads every message." />);
      expect($(".orr-composer__hint").textContent).toBe("The keeper reads every message.");
    });

    it("Enter on a keyboard with a trackpad attached sends, and Shift+Enter does not", () => {
      device("(pointer: coarse)", "(any-pointer: fine)");
      const onSend = vi.fn();
      draw(<Composer onSend={onSend} defaultValue="Hello" />);
      key($("textarea"), { key: "Enter", code: "Enter", shiftKey: true });
      key($("textarea"), { key: "Enter", code: "Enter", isComposing: true });
      expect(onSend).not.toHaveBeenCalled();
      key($("textarea"), { key: "Enter", code: "Enter" });
      expect(onSend.mock.calls).toEqual([["Hello"]]);
    });

    it("a stylus is no keyboard: Android's own Enter has no key code name", () => {
      device("(pointer: coarse)", "(any-pointer: fine)");
      const onSend = vi.fn();
      draw(<Composer onSend={onSend} defaultValue="Hello" />);
      key($("textarea"), { key: "Enter", code: "" });
      expect(onSend).not.toHaveBeenCalled();
    });
  });

  it("puts a keyboard's focus back in the box when Send and then Stop go away", async () => {
    const onSend = vi.fn();
    draw(<Desk onSend={onSend} />);
    type("Hello");
    await press(named("Send"));
    expect(onSend).toHaveBeenCalledWith("Hello");
    expect(document.activeElement).toBe($("textarea"));
    await press(named("Stop"));
    expect(named("Stop")).toBeNull();
    expect(document.activeElement).toBe($("textarea"));
  });

  it("leaves a pointer's focus alone: the box would draw a ring, and a phone its keyboard", async () => {
    draw(<Desk />);
    type("Hello");
    const send = named("Send");
    // jsdom has no pointer: it says :focus-visible of any focus.
    const matches = send.matches.bind(send);
    vi.spyOn(send, "matches").mockImplementation(
      (s: string) => s !== ":focus-visible" && matches(s),
    );
    await press(send);
    expect(named("Stop")).not.toBeNull();
    expect(document.activeElement).not.toBe($("textarea"));
  });
});

describe("CodeBlock", () => {
  const wide = (scrollWidth: number) => {
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(
      scrollWidth,
    );
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(100);
  };
  const tabStop = () =>
    ["tabindex", "role", "aria-label"].map((a) => $("pre").getAttribute(a));

  it("is a named tab stop while it scrolls", () => {
    wide(400);
    draw(<CodeBlock language="bash">npm install</CodeBlock>);
    expect(tabStop()).toEqual(["0", "group", "Shell code"]);
  });

  it("is no tab stop when every line fits", () => {
    wide(100);
    draw(<CodeBlock language="bash">npm install</CodeBlock>);
    expect(tabStop()).toEqual([null, null, null]);
  });

  it("names Copy after the language or the label, and says code once without either", () => {
    const copy = () => $("button").getAttribute("aria-label");
    draw(<CodeBlock language="tsx">x</CodeBlock>);
    expect(copy()).toBe("Copy TSX code");
    draw(<CodeBlock label="Deploy">x</CodeBlock>);
    expect(copy()).toBe("Copy Deploy code");
    draw(<CodeBlock>x</CodeBlock>);
    expect(copy()).toBe("Copy code");
  });
});
