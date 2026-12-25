// @vitest-environment jsdom
// Voice's parts, used the way people and apps really use them: a key held too long, a second finger, a press that
// outlives its button, a dialog inside, an app that asks first.
import { act, createRef, StrictMode, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Composer } from "../composer/Composer";
import { Dialog } from "../dialog/Dialog";
import { Menu } from "../menu/Menu";
import { Popover } from "../popover/Popover";
import { Select } from "../select/Select";
import type { VoiceEngine, VoiceEvent } from "./engine";
import { useVoice, type UseVoiceOptions, type VoiceSession } from "./useVoice";
import { HOLD_MS, Voice, type VoiceButtonProps } from "./Voice";

(
  globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

/** An engine that does nothing by itself: the test says what happens. */
function makeEngine() {
  const listeners = new Set<(event: VoiceEvent) => void>();
  const calls: string[] = [];
  const log = (name: string) => () => void calls.push(name);
  const engine: VoiceEngine = {
    needsNetwork: false,
    open: async () => void calls.push("open"),
    close: log("close"),
    setMode: log("setMode"),
    setMuted: (on) => void calls.push(on ? "mute" : "unmute"),
    setSpeakReplies: log("setSpeakReplies"),
    press: log("press"),
    release: log("release"),
    discard: log("discard"),
    interrupt: log("interrupt"),
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    level: () => 0.5,
  };
  return {
    engine,
    calls,
    count: (name: string) => calls.filter((c) => c === name).length,
    send: (event: VoiceEvent) =>
      act(() => listeners.forEach((listener) => listener(event))),
  };
}

let host: HTMLDivElement;
let root: Root;
let voice: ReturnType<typeof makeEngine>;
let session: VoiceSession;
let pageTime = 0;

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.spyOn(performance, "now").mockImplementation(() => pageTime);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  voice = makeEngine();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function Chat({
  children = (s) =>
    s.active ? (
      <Voice.Bar />
    ) : (
      <Composer
        defaultValue="Two seats"
        onSend={sent}
        tools={<Voice.Button />}
      />
    ),
  rootProps,
  ...options
}: Omit<UseVoiceOptions, "engine"> & {
  children?: (session: VoiceSession) => ReactNode;
  rootProps?: Partial<Parameters<typeof Voice.Root>[0]>;
}) {
  const s = useVoice({ engine: voice.engine, ...options });
  session = s;
  return (
    <Voice.Root {...rootProps} session={s}>
      {children(s)}
    </Voice.Root>
  );
}
const sent = vi.fn();
/** A microphone the app put somewhere of its own, so it stays while the session's state changes. */
const alone =
  (props: VoiceButtonProps = {}) =>
  () => <Voice.Button {...props} />;

const show = (node: ReactNode) => act(async () => root.render(node));
const button = (name: string) => {
  const found = [...document.querySelectorAll<HTMLElement>("button")].find(
    (b) => (b.getAttribute("aria-label") ?? b.textContent) === name,
  );
  if (!found) throw new Error(`no button named ${name}`);
  return found;
};
/** A popup is placed, and takes focus, a frame after it opens. */
const settle = () =>
  act(async () => void (await new Promise((done) => setTimeout(done, 40))));
const start = () => act(async () => session.start());
const talk = () => button("Talk");

/** A key event as a browser sends it, with the click a button makes of it unless something prevented that. */
let armed: Element | null = null;
// `at` is for a control in a dialog, which jsdom, with no top layer, cannot focus.
const down = (
  key: string,
  init: KeyboardEventInit = {},
  at = document.activeElement as HTMLElement,
) =>
  act(async () => {
    const event = new KeyboardEvent("keydown", {
      key,
      bubbles: true,
      cancelable: true,
      ...init,
    });
    const go = at.dispatchEvent(event) && at.tagName === "BUTTON";
    if (go && key === "Enter") at.click();
    if (go && key === " ") armed = at;
  });
const up = (key: string) =>
  act(async () => {
    const at = document.activeElement as HTMLElement;
    const event = new KeyboardEvent("keyup", {
      key,
      bubbles: true,
      cancelable: true,
    });
    const go = at.dispatchEvent(event) && key === " " && armed === at;
    armed = null;
    if (go) at.click();
  });
const pointer = (
  type: string,
  on: Element = talk(),
  init: PointerEventInit = {},
) =>
  act(async () => {
    const event = new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      button: 0,
      ...init,
    });
    Object.defineProperty(event, "pointerId", { value: init.pointerId ?? 1 });
    Object.defineProperty(event, "isPrimary", {
      value: init.isPrimary ?? false,
    });
    on.dispatchEvent(event);
  });
const mouseClick = (on: Element = talk()) =>
  act(
    async () =>
      void on.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }),
      ),
  );

describe("a key held across a change of buttons", () => {
  it("Enter held on End does not open the microphone again", async () => {
    await show(<Chat />);
    await start();
    act(() => button("End").focus());
    await down("Enter");
    expect(session.active).toBe(false);
    expect(document.activeElement).toBe(talk());
    await down("Enter", { repeat: true });
    expect([session.active, voice.count("open")]).toEqual([false, 1]);
    await up("Enter");
    await down("Enter");
    expect(voice.count("open")).toBe(2);
  });

  it("Enter held on Talk does not mute a hands-free session as it starts", async () => {
    await show(<Chat mode="hands-free" />);
    act(() => talk().focus());
    await down("Enter");
    expect(document.activeElement).toBe(button("Mute"));
    await down("Enter", { repeat: true });
    expect(session.muted).toBe(false);
  });

  it("Enter held on Type instead does not send the draft", async () => {
    sent.mockClear();
    await show(<Chat />);
    await start();
    voice.send({ type: "problem", problem: "denied" });
    act(() => button("Type instead").focus());
    await down("Enter");
    expect(document.activeElement?.tagName).toBe("TEXTAREA");
    await down("Enter", { repeat: true });
    expect(sent).not.toHaveBeenCalled();
    await up("Enter");
    await down("Enter");
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it("Space held to talk does not press Try again when the engine fails", async () => {
    await show(<Chat />);
    await start();
    act(() => talk().focus());
    await down(" ");
    voice.send({ type: "problem", problem: "engine" });
    expect(document.activeElement).toBe(button("Try again"));
    await down(" ", { repeat: true });
    await up(" ");
    expect([session.status, voice.count("open")]).toEqual(["error", 1]);
  });

  it("Enter held on Mute mutes once, and does not leave the microphone open by chance", async () => {
    await show(<Chat mode="hands-free">{alone()}</Chat>);
    await start();
    act(() => button("Mute").focus());
    await down("Enter");
    await down("Enter", { repeat: true });
    expect([
      session.muted,
      voice.calls.filter((c) => c.endsWith("mute")),
    ]).toEqual([true, ["mute"]]);
  });

  it("Escape held drops the turn and stops there", async () => {
    await show(<Chat />);
    await start();
    act(() => talk().focus());
    await down(" ");
    await down("Escape");
    expect(session.announcement).toBe("Not sent.");
    await down("Escape", { repeat: true });
    expect(session.active).toBe(true);
    await down("Escape");
    expect(session.active).toBe(false);
  });
});

describe("a hold", () => {
  it("a second finger lifted does not send what the first is still saying", async () => {
    await show(<Chat />);
    await start();
    talk().setPointerCapture = () => {};
    await pointer("pointerdown");
    pageTime += HOLD_MS;
    await pointer("pointerdown", talk(), { pointerId: 2 });
    await pointer("pointerup", talk(), { pointerId: 2 });
    expect([session.talking, voice.count("release")]).toEqual([true, 0]);
    await pointer("pointercancel", talk(), { pointerId: 2 });
    expect([session.talking, voice.count("discard")]).toEqual([true, 0]);
    await pointer("pointerup");
    expect([session.talking, voice.count("release")]).toEqual([false, 1]);
  });

  it("a key let go does not send what the pointer still holds", async () => {
    await show(<Chat />);
    await start();
    talk().setPointerCapture = () => {};
    act(() => talk().focus());
    await pointer("pointerdown");
    await down("Enter");
    pageTime += HOLD_MS;
    await up("Enter");
    expect(session.talking).toBe(true);
    await pointer("pointerup");
    expect(session.talking).toBe(false);
  });

  it("whose end never came does not stop the next press, by pointer or by key", async () => {
    await show(<Chat />);
    await start();
    talk().setPointerCapture = () => {};
    act(() => talk().focus());
    // macOS sends no keyup for a key let go while Command is down.
    await down("Enter");
    await pointer("pointerdown");
    await pointer("pointerup");
    expect([session.talking, voice.count("release")]).toEqual([false, 1]);
    await pointer("pointerdown", talk(), { pointerId: 5 });
    await pointer("pointerdown", talk(), { pointerId: 6, isPrimary: true });
    await pointer("pointerup", talk(), { pointerId: 6 });
    expect([session.talking, voice.count("release")]).toEqual([false, 2]);
  });

  it("that outlives the engine leaves the next press whole", async () => {
    await show(<Chat>{alone()}</Chat>);
    await start();
    act(() => talk().focus());
    await down(" ");
    voice.send({ type: "problem", problem: "engine" });
    await up(" ");
    expect([session.status, voice.count("open")]).toEqual(["error", 1]);
    await start();
    await down(" ");
    expect([session.talking, voice.count("press")]).toEqual([true, 2]);
  });

  it("let go after the engine failed does not start again by itself", async () => {
    await show(<Chat>{alone()}</Chat>);
    await start();
    talk().setPointerCapture = () => {};
    await pointer("pointerdown");
    pageTime += 900;
    voice.send({ type: "problem", problem: "engine" });
    await pointer("pointerup");
    await mouseClick();
    expect([session.status, voice.count("open")]).toEqual(["error", 1]);
    await pointer("pointerdown");
    await pointer("pointerup");
    await mouseClick();
    expect(voice.count("open")).toBe(2);
  });

  it("whose button goes away drops the turn, so nothing keeps listening", async () => {
    await show(<Chat>{alone()}</Chat>);
    await start();
    act(() => talk().focus());
    await down(" ");
    await show(<Chat>{() => <p>Settings</p>}</Chat>);
    expect([
      session.talking,
      voice.count("discard"),
      voice.count("release"),
    ]).toEqual([false, 1, 0]);
  });

  it("whose button is disabled can still be let go", async () => {
    await show(<Chat>{alone()}</Chat>);
    await start();
    act(() => talk().focus());
    await down(" ");
    pageTime += HOLD_MS;
    await show(
      <Chat>{alone({ disabled: true, focusableWhenDisabled: true })}</Chat>,
    );
    await up(" ");
    expect(session.talking).toBe(false);
  });

  it("does not begin on a disabled button", async () => {
    await show(<Chat>{alone({ disabled: true })}</Chat>);
    await start();
    talk().setPointerCapture = () => {};
    await pointer("pointerdown");
    expect(session.talking).toBe(false);
    act(() => talk().focus());
    await down(" ");
    expect([session.talking, voice.count("press")]).toEqual([false, 0]);
  });

  it("the right button, and a hold that leaves the window, send nothing", async () => {
    await show(<Chat />);
    await start();
    talk().setPointerCapture = () => {};
    await pointer("pointerdown", talk(), { button: 2 });
    expect(voice.count("press")).toBe(0);
    act(() => talk().focus());
    await down(" ");
    pageTime += 900;
    act(
      () =>
        void talk().dispatchEvent(
          new FocusEvent("focusout", { bubbles: true }),
        ),
    );
    expect([session.talking, voice.count("release")]).toEqual([false, 0]);
  });
});

describe("what the fixes above must not break", () => {
  it("a canceled touch does not swallow the next click that comes with no press of its own", async () => {
    await show(<Chat>{alone()}</Chat>);
    await start();
    talk().setPointerCapture = () => {};
    await pointer("pointerdown");
    await pointer("pointercancel");
    expect(session.talking).toBe(false);
    await act(async () => session.end());
    await mouseClick();
    expect(voice.count("open")).toBe(2);
  });

  it("a pointerup with no id and no press before it is no error", async () => {
    const uncaught = vi.fn((event: Event) => event.preventDefault());
    window.addEventListener("error", uncaught);
    await show(<Chat />);
    // jsdom before 22 and some automation send pointer events with no pointerId.
    await act(
      async () =>
        void talk().dispatchEvent(
          new MouseEvent("pointerup", { bubbles: true }),
        ),
    );
    window.removeEventListener("error", uncaught);
    expect(uncaught).not.toHaveBeenCalled();
  });

  it("Escape on an open disclosure, in a dialog that holds the part, leaves the dialog open", async () => {
    Element.prototype.getAnimations ??= () => [];
    const onOpenChange = vi.fn();
    await show(
      <Dialog.Root defaultOpen onOpenChange={onOpenChange}>
        <Dialog.Popup>
          <Dialog.Title>Talk to it</Dialog.Title>
          <Chat>{() => <button aria-expanded="true">Steps</button>}</Chat>
        </Dialog.Popup>
      </Dialog.Root>,
    );
    await start();
    await settle();
    await act(async () => session.press());
    await down("Escape", {}, button("Steps"));
    expect([session.active, session.announcement]).toEqual([true, "Not sent."]);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("Space and Enter held in the text box still repeat after a press removed its button", async () => {
    await show(<Chat />);
    await start();
    act(() => button("End").focus());
    await down("Enter");
    await up("Enter");
    const box = host.querySelector("textarea")!;
    act(() => box.focus());
    await down(" ");
    const held = new KeyboardEvent("keydown", {
      key: " ",
      repeat: true,
      bubbles: true,
      cancelable: true,
    });
    act(() => void box.dispatchEvent(held));
    expect(held.defaultPrevented).toBe(false);
  });

  it("two taps by touch start a turn and send it, with the clicks that follow", async () => {
    await show(<Chat />);
    await start();
    talk().setPointerCapture = () => {};
    const tap = async (pointerId: number) => {
      await pointer("pointerdown", talk(), { pointerId, isPrimary: true });
      await pointer("pointerup", talk(), { pointerId, isPrimary: true });
      await mouseClick();
    };
    await tap(7);
    expect([session.talking, voice.count("press")]).toEqual([true, 1]);
    await tap(8);
    expect([session.talking, voice.count("release")]).toEqual([false, 1]);
  });
});

describe("the app's own props", () => {
  it("refs reach the elements", async () => {
    const box = createRef<HTMLDivElement>();
    const level = createRef<HTMLSpanElement>();
    const mic = createRef<HTMLButtonElement>();
    const given = vi.fn();
    await show(
      <Chat rootProps={{ ref: box }}>
        {() => (
          <>
            <Voice.Button ref={mic} />
            <Voice.Level ref={level} />
            <Voice.Caption ref={given} />
          </>
        )}
      </Chat>,
    );
    expect(mic.current).toBe(talk());
    expect(given.mock.calls[0][0].className).toContain("orr-voice-caption");
    expect(level.current?.className).toContain("orr-voice-level");
    expect(box.current?.className).toContain("orr-voice");
    await show(null);
    expect([box.current, level.current]).toEqual([null, null]);
  });

  it("an app that prevents a press, such as to ask for consent, keeps the microphone shut", async () => {
    const onClick = vi.fn((event: { preventDefault(): void }) =>
      event.preventDefault(),
    );
    await show(<Chat>{alone({ onClick })}</Chat>);
    act(() => talk().focus());
    await down("Enter");
    expect(onClick).toHaveBeenCalledTimes(1);
    expect([session.active, voice.count("open")]).toEqual([false, 0]);
  });

  it("an app that prevents a pointer press keeps it from talking, and the click after it does nothing", async () => {
    await show(
      <Chat>
        {alone({ onPointerDown: (event) => event.preventDefault() })}
      </Chat>,
    );
    await start();
    await pointer("pointerdown");
    await pointer("pointerup");
    await mouseClick();
    expect([session.talking, voice.count("press")]).toEqual([false, 0]);
  });

  it("an app that prevents a key keeps it from talking", async () => {
    await show(
      <Chat>{alone({ onKeyDown: (event) => event.preventDefault() })}</Chat>,
    );
    await start();
    act(() => talk().focus());
    await down(" ");
    expect(voice.count("press")).toBe(0);
  });
});

describe("Escape that was meant for something else", () => {
  it("ends an input method's word, not the session", async () => {
    await show(<Chat>{() => <input />}</Chat>);
    await start();
    act(() => host.querySelector("input")!.focus());
    await down("Escape", { isComposing: true });
    expect(session.active).toBe(true);
    await down("Escape");
    expect(session.active).toBe(false);
  });

  it("closes a dialog opened inside, not the session", async () => {
    Element.prototype.getAnimations ??= () => [];
    await show(
      <Chat>
        {() => (
          <Dialog.Root defaultOpen>
            <Dialog.Popup>
              <Dialog.Title>Voices</Dialog.Title>
              <button>Pick</button>
            </Dialog.Popup>
          </Dialog.Root>
        )}
      </Chat>,
    );
    await start();
    await settle();
    await down("Escape", {}, button("Pick"));
    expect(session.active).toBe(true);
    await vi.waitFor(() =>
      expect(document.querySelector(".orr-dialog")).toBeNull(),
    );
  });
});

describe("Escape in Voice's own floating places", () => {
  it("in a bar the app put in a portal, stops the microphone", async () => {
    await show(<Chat>{() => createPortal(<Voice.Bar />, document.body)}</Chat>);
    await start();
    act(() => button("End").focus());
    await down("Escape");
    expect(session.active).toBe(false);
  });

  it("in a dialog that holds the whole part, drops the turn and leaves the dialog open", async () => {
    Element.prototype.getAnimations ??= () => [];
    const onOpenChange = vi.fn();
    await show(
      <Dialog.Root defaultOpen onOpenChange={onOpenChange}>
        <Dialog.Popup>
          <Dialog.Title>Talk to it</Dialog.Title>
          <Chat />
        </Dialog.Popup>
      </Dialog.Root>,
    );
    await start();
    await settle();
    await down(" ", {}, talk());
    await down("Escape", {}, talk());
    expect([session.active, session.announcement]).toEqual([true, "Not sent."]);
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe("Escape on what floats inside", () => {
  const menu = (
    <Menu.Root>
      <Menu.Trigger>Open</Menu.Trigger>
      <Menu.Popup>
        <Menu.Item value="a">A</Menu.Item>
      </Menu.Popup>
    </Menu.Root>
  );
  const popover = (
    <Popover.Root>
      <Popover.Trigger>Open</Popover.Trigger>
      <Popover.Popup>
        <button>In</button>
      </Popover.Popup>
    </Popover.Root>
  );
  const select = (
    <Select.Root items={{ a: "A" }}>
      <Select.Trigger aria-label="Open" />
      <Select.Popup>
        <Select.Item value="a">A</Select.Item>
      </Select.Popup>
    </Select.Root>
  );
  it.each([
    ["a menu", menu],
    ["a popover", popover],
    ["a select", select],
  ])("closes %s first, then ends the session", async (_, part) => {
    Element.prototype.getAnimations ??= () => [];
    await show(<Chat>{() => part}</Chat>);
    await start();
    const trigger = button("Open");
    act(() => trigger.focus());
    await act(async () => {
      trigger.dispatchEvent(
        new MouseEvent("pointerdown", { bubbles: true, cancelable: true }),
      );
      trigger.dispatchEvent(
        new MouseEvent("mousedown", { bubbles: true, cancelable: true }),
      );
      trigger.click();
    });
    if (trigger.getAttribute("aria-expanded") !== "true")
      await act(async () => trigger.click());
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    await settle();
    await down("Escape");
    await settle();
    expect([trigger.getAttribute("aria-expanded"), session.active]).toEqual([
      "false",
      true,
    ]);
    act(() => trigger.focus());
    await down("Escape");
    expect(session.active).toBe(false);
  });
});

describe("focus", () => {
  it("stays in the part when Escape ends the session from a switch that was just used", async () => {
    await show(<Chat />);
    await start();
    const handsFree = host.querySelector<HTMLElement>('[role="switch"]')!;
    act(() => handsFree.focus());
    await act(async () => handsFree.click());
    expect([session.mode, document.activeElement]).toEqual([
      "hands-free",
      handsFree,
    ]);
    await down("Escape");
    expect(session.active).toBe(false);
    expect(document.activeElement).toBe(talk());
  });

  it("is not taken by a swap after a press on plain text", async () => {
    await show(
      <Chat>
        {(s) => (
          <>
            <p>Words</p>
            {s.active ? <Voice.Bar /> : <Voice.Button />}
          </>
        )}
      </Chat>,
    );
    await start();
    await act(async () => button("Talk").click());
    await act(
      async () =>
        void host
          .querySelector("p")!
          .dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })),
    );
    await act(async () => session.end());
    expect(document.activeElement).toBe(document.body);
  });

  it("Type instead, when focus had moved on, does not send a later End to the text box", async () => {
    const outside = document.createElement("input");
    document.body.append(outside);
    await show(<Chat />);
    await start();
    voice.send({ type: "problem", problem: "engine" });
    act(() => outside.focus());
    await act(async () => button("Type instead").click());
    expect(document.activeElement).toBe(outside);
    outside.remove();
    await start();
    act(() => button("End").focus());
    await down("Enter");
    expect(document.activeElement).toBe(talk());
  });
});

describe("servers, StrictMode and motion", () => {
  const parts = (
    <Chat>
      {(s) => (
        <>
          <Voice.Bar />
          <Voice.Button />
          {s.turns.map((turn) => (
            <Voice.Text key={turn.id} turn={turn} />
          ))}
        </>
      )}
    </Chat>
  );

  it("renders with no window, and hydrates offline with no mismatch", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    voice.engine.needsNetwork = true;
    const { window, document: page, matchMedia, navigator: nav } = globalThis;
    vi.stubGlobal("window", undefined);
    vi.stubGlobal("document", undefined);
    vi.stubGlobal("matchMedia", undefined);
    vi.stubGlobal("navigator", undefined);
    const two = (
      <StrictMode>
        {parts}
        {parts}
      </StrictMode>
    );
    let html: string;
    try {
      html = renderToString(two);
    } finally {
      Object.assign(globalThis, { window, document: page, matchMedia });
      vi.stubGlobal("window", window);
      vi.stubGlobal("document", page);
      vi.stubGlobal("navigator", nav);
    }
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const recovered = vi.fn();
    act(() => root.unmount());
    host.innerHTML = html;
    await act(async () => {
      root = hydrateRoot(host, two, { onRecoverableError: recovered });
    });
    expect(recovered).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
    const ids = [...host.querySelectorAll("[id]")].map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("StrictMode starts once, and leaves no frame, timer or listener behind when it goes", async () => {
    const frames = new Map<number, FrameRequestCallback>();
    let id = 0;
    vi.stubGlobal(
      "requestAnimationFrame",
      (fn: FrameRequestCallback) => (frames.set(++id, fn), id),
    );
    vi.stubGlobal("cancelAnimationFrame", (n: number) => frames.delete(n));
    const heard = new Set<() => void>();
    const motion = {
      matches: false,
      addEventListener: (_: string, fn: () => void) => heard.add(fn),
      removeEventListener: (_: string, fn: () => void) => heard.delete(fn),
    };
    vi.stubGlobal("matchMedia", () => motion);
    const set = vi.spyOn(window, "setInterval");
    const clear = vi.spyOn(window, "clearInterval");
    await show(
      <StrictMode>
        <Chat mode="hands-free" />
      </StrictMode>,
    );
    await start();
    expect([session.status, voice.count("open"), heard.size]).toEqual([
      "listening",
      1,
      1,
    ]);
    const level = host.querySelector<HTMLElement>(".orr-voice-level")!;
    const running = frames.size;
    motion.matches = true;
    act(() => heard.forEach((fn) => fn()));
    expect([level.dataset.step, running - frames.size]).toEqual(["2", 1]);
    expect((level.firstElementChild as HTMLElement).style.transform).toBe("");
    motion.matches = false;
    act(() => heard.forEach((fn) => fn()));
    expect([level.dataset.step, frames.size]).toEqual([undefined, running]);
    motion.matches = true;
    act(() => heard.forEach((fn) => fn()));
    await show(null);
    expect(heard.size).toBe(0);
    const timers = set.mock.results
      .filter((_, i) => set.mock.calls[i][1] === 500)
      .map((r) => r.value);
    const cleared = clear.mock.calls.map(([t]) => t);
    expect(timers.length).toBeGreaterThan(0);
    expect(timers.every((t) => cleared.includes(t))).toBe(true);
  });

  it("the state is announced from a region that was there before it", async () => {
    await show(<Chat />);
    const region = host.querySelector(".orr-voice__announcement")!;
    expect(region.textContent).toBe("");
    await start();
    expect(region.isConnected).toBe(true);
    expect(region.textContent).toContain("Ready.");
    expect(host.querySelectorAll(".orr-voice__announcement")).toHaveLength(1);
  });
});
